import { create } from 'zustand'
import { supabase, db } from '@/lib/supabase'

const DEFAULT_COMPANY = {
  id: 'a0000000-0000-4000-8000-000000000001',
  name: 'FIIRMAOSHPA',
}

const DEFAULT_BRANCH = {
  id: 'b0000000-0000-4000-8000-000000000001',
  name: 'Sede Principal',
}

const ALL_MODULES = [
  'dashboard',
  'clients',
  'investments',
  'loans',
  'collections',
  'cash',
  'employees',
  'advertising',
  'ai',
  'reports',
  'audit',
  'settings',
]

// Módulos base para clientes: Préstamos, Inversiones, Anuncios (+ servicios extra si se habilitan)
const CLIENT_MODULES = ['dashboard', 'loans', 'investments', 'advertising']

const ROLE_DEFAULT_MODULES = {
  super_admin: ALL_MODULES,
  admin: ALL_MODULES,
  manager: [
    'dashboard',
    'clients',
    'investments',
    'loans',
    'collections',
    'cash',
    'employees',
    'advertising',
    'reports',
  ],
  gerente: ['dashboard', 'clients', 'loans', 'collections', 'cash', 'reports'],
  employee: ['dashboard', 'clients', 'loans', 'collections'],
  client: CLIENT_MODULES,
  pending: ['dashboard'],
  other_pending: ['dashboard'],
}

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Administrador',
  manager: 'Gerente Operativo',
  gerente: 'Gerente',
  employee: 'Empleado',
  client: 'Cliente',
  pending: 'Pendiente de aprobación',
  other_pending: 'Pendiente de aprobación',
}

function normalizePerms(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (Array.isArray(raw.modules)) {
    const map = {}
    for (const m of raw.modules) map[m] = true
    return map
  }
  return Object.keys(raw).length > 0 ? raw : null
}

async function buildEnrichedUser(authUser) {
  if (!authUser) return null

  let profile = null
  try {
    const { data } = await supabase
      .from('profiles')
      .select('*, roles(id, code, name, permissions), companies(id, name), branches(id, name)')
      .eq('id', authUser.id)
      .maybeSingle()
    profile = data || null
  } catch (e) {
    console.error('Error cargando perfil:', e)
  }

  // Nunca usar authUser.user_metadata.role_code para escalar a super_admin
  const rawCode = (
    profile?.roles?.code ||
    profile?.role_code ||
    (profile?.role_id ? 'employee' : 'pending')
  ).toLowerCase()

  const profilePerms = normalizePerms(profile?.permissions)
  const rolePerms = normalizePerms(profile?.roles?.permissions)
  const effectivePermissions = profilePerms || rolePerms || null

  const roleObj = {
    id: profile?.roles?.id || profile?.role_id || null,
    code: rawCode,
    name: profile?.roles?.name || ROLE_LABELS[rawCode] || rawCode,
    permissions: effectivePermissions,
  }

  let linkedClient = null
  try {
    linkedClient = await db.getClientByUserId(authUser.id, authUser.email)
  } catch (e) {
    console.error('Error vinculando cliente:', e)
  }

  const companyObj = profile?.companies || {
    id: profile?.company_id || DEFAULT_COMPANY.id,
    name: DEFAULT_COMPANY.name,
  }

  const branchObj = profile?.branches || {
    id: profile?.branch_id || DEFAULT_BRANCH.id,
    name: DEFAULT_BRANCH.name,
  }

  return {
    id: authUser.id,
    email: authUser.email,
    full_name:
      profile?.full_name ||
      (linkedClient
        ? `${linkedClient.first_name || ''} ${linkedClient.last_name || ''}`.trim()
        : '') ||
      authUser.email?.split('@')[0] ||
      'Usuario',
    role: roleObj,
    company: companyObj,
    branch: branchObj,
    client: linkedClient,
  }
}

const useAuthStore = create((set, get) => ({
  user: null,
  loading: false,
  error: null,
  preferences: {
    language: 'es',
    font_size: 'normal',
  },

  restoreSession: async () => {
    set({ loading: true, error: null })
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      if (data?.session?.user) {
        const enriched = await buildEnrichedUser(data.session.user)
        set({ user: enriched, loading: false })
      } else {
        set({ user: null, loading: false })
      }
    } catch (err) {
      set({ error: err.message, loading: false })
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null })
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      const enriched = await buildEnrichedUser(data.user)
      set({ user: enriched, loading: false })
      return enriched
    } catch (err) {
      set({ error: err.message, loading: false })
      throw err
    }
  },

  logout: async () => {
    set({ loading: true, error: null })
    try {
      await Promise.race([
        supabase.auth.signOut(),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ])
    } catch (e) {
      console.error('Error al cerrar sesión:', e)
    } finally {
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
            localStorage.removeItem(k)
          }
        })
      } catch (_) {}
      set({ user: null, loading: false, error: null })
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
  },

  hasPermission: (module, action = 'view') => {
    const { user } = get()
    if (!user) return false
    const code = (user?.role?.code || '').toLowerCase()
    if (['super_admin', 'admin'].includes(code)) return true

    const perms = user?.role?.permissions
    if (perms && typeof perms === 'object' && Object.keys(perms).length > 0) {
      const modPerms = perms[module]
      if (Array.isArray(modPerms)) return modPerms.includes(action) || modPerms.includes('all')
      if (typeof modPerms === 'boolean') return modPerms
      if (modPerms && typeof modPerms === 'object') {
        return Boolean(modPerms[action] ?? modPerms.view)
      }
      // Si es cliente y no se especificó el módulo extra en perms, permitir solo sus módulos base
      if (code === 'client') return CLIENT_MODULES.includes(module)
      return module === 'dashboard'
    }

    const allowed = ROLE_DEFAULT_MODULES[code] || ROLE_DEFAULT_MODULES.pending
    return allowed.includes(module)
  },

  updatePreferences: (patch) => {
    set((state) => ({
      preferences: { ...state.preferences, ...patch },
    }))
  },
}))

export default useAuthStore
