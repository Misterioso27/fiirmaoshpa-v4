import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Save,
  UserCheck,
  UserX,
  RefreshCw,
  Shield,
  User,
  Lock,
  Sliders,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const MODULE_OPTIONS = [
  { key: 'dashboard',   label: 'Dashboard' },
  { key: 'clients',     label: 'Clientes' },
  { key: 'investments', label: 'Inversiones' },
  { key: 'loans',       label: 'Préstamos' },
  { key: 'collections', label: 'Cobranzas' },
  { key: 'cash',        label: 'Caja' },
  { key: 'employees',   label: 'Empleados' },
  { key: 'advertising', label: 'Publicidad' },
  { key: 'ai',          label: 'Agentes IA' },
  { key: 'reports',     label: 'Reportes' },
  { key: 'audit',       label: 'Auditoría' },
  { key: 'settings',    label: 'Configuración' },
]

const ROLE_PRESETS = {
  admin_op: {
    label: 'Administrador Operativo',
    roleCode: 'manager',
    permissions: {
      dashboard: true, clients: true, investments: true, loans: true,
      collections: true, cash: true, employees: true, advertising: true,
      reports: true, ai: false, audit: false, settings: false,
    },
  },
  analyst: {
    label: 'Analista / Cobranzas',
    roleCode: 'employee',
    permissions: {
      dashboard: true, clients: true, investments: false, loans: true,
      collections: true, cash: false, employees: false, advertising: false,
      reports: false, ai: false, audit: false, settings: false,
    },
  },
  cashier: {
    label: 'Cajero / Tesorería',
    roleCode: 'employee',
    permissions: {
      dashboard: true, clients: true, investments: false, loans: true,
      collections: true, cash: true, employees: false, advertising: false,
      reports: false, ai: false, audit: false, settings: false,
    },
  },
  ads: {
    label: 'Publicidad / Anuncios',
    roleCode: 'employee',
    permissions: {
      dashboard: true, clients: false, investments: false, loans: false,
      collections: false, cash: false, employees: false, advertising: true,
      reports: false, ai: false, audit: false, settings: false,
    },
  },
  custom: {
    label: 'Personalizado',
    roleCode: 'employee',
    permissions: { dashboard: true },
  },
}

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, preferences, updatePreferences } = useAuthStore()

  const roleCode = (user?.role?.code || '').toLowerCase()
  const isAdmin = ['super_admin', 'admin'].includes(roleCode)
  const isClient = roleCode === 'client' || !isAdmin

  const initialTab = isClient ? 'preferences' : (searchParams.get('tab') || 'general')
  const [activeTab, setActiveTab] = useState(initialTab)

  const [notice, setNotice] = useState(null)
  const showNotice = (type, text) => {
    setNotice({ type, text })
    setTimeout(() => setNotice(null), 4000)
  }

  // ---- Estado: Configuración General (solo Admin) ----
  const [generalForm, setGeneralForm] = useState({
    banner_position: 'Parte superior del Dashboard',
    legal_rep_name: 'CÉSAR AUGUSTO DE LOS SANTOS PEREZ',
    legal_rep_title: 'Gerente de Operaciones / CEO / Co-Propietario',
    legal_rep_doc: '224-0001237-7',
    legal_rep_address: '',
  })
  const [savingGeneral, setSavingGeneral] = useState(false)

  // ---- Estado: Solicitudes de Cuenta (solo Admin) ----
  const [requests, setRequests] = useState([])
  const [loadingRequests, setLoadingRequests] = useState(false)

  // ---- Estado: Colaboradores y Permisos (solo Admin) ----
  const [collabForm, setCollabForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    preset: 'analyst',
    permissions: { ...ROLE_PRESETS.analyst.permissions },
  })
  const [savingCollab, setSavingCollab] = useState(false)

  // ---- Estado: Perfil y Seguridad (Cliente y Admin) ----
  const [profileName, setProfileName] = useState(user?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    if (isClient && activeTab !== 'preferences') {
      setActiveTab('preferences')
    }
  }, [isClient, activeTab])

  useEffect(() => {
    setProfileName(user?.full_name || '')
  }, [user?.full_name])

  const loadRequests = useCallback(async () => {
    if (!isAdmin) return
    setLoadingRequests(true)
    try {
      const { data, error } = await supabase
        .from('account_requests')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      setRequests(data || [])
    } catch (err) {
      showNotice('error', `Error cargando solicitudes: ${err.message}`)
    } finally {
      setLoadingRequests(false)
    }
  }, [isAdmin])

  useEffect(() => {
    if (isAdmin && activeTab === 'requests') {
      loadRequests()
    }
  }, [isAdmin, activeTab, loadRequests])

  function handleTabChange(tab) {
    if (isClient && tab !== 'preferences') return
    setActiveTab(tab)
    setSearchParams({ tab })
  }

  async function handleSaveGeneral(e) {
    e.preventDefault()
    if (!isAdmin) return
    setSavingGeneral(true)
    try {
      const { error } = await supabase
        .from('companies')
        .update({
          metadata: generalForm,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user?.company?.id || 'a0000000-0000-4000-8000-000000000001')
      if (error) throw error
      showNotice('success', 'Configuración general guardada.')
    } catch (err) {
      showNotice('error', err.message || 'No se pudo guardar la configuración.')
    } finally {
      setSavingGeneral(false)
    }
  }

  async function handleApproveRequest(req) {
    if (!isAdmin) return
    try {
      const { error } = await supabase.rpc('approve_account_request', {
        p_request_id: req.id,
        p_role_code: req.requested_role || 'client',
        p_position: null,
        p_department_id: null,
        p_permissions:
          req.requested_role === 'client'
            ? {
                dashboard: true,
                loans: true,
                investments: true,
                advertising: true,
                reports: true,
                client_settings: true,
              }
            : null,
      })
      if (error) throw error
      showNotice('success', `Solicitud de ${req.full_name || req.email} aprobada.`)
      await loadRequests()
    } catch (err) {
      showNotice('error', `Error al aprobar: ${err.message}`)
    }
  }

  async function handleRejectRequest(req) {
    if (!isAdmin) return
    try {
      const { error } = await supabase
        .from('account_requests')
        .update({ status: 'rejected', updated_at: new Date().toISOString() })
        .eq('id', req.id)
      if (error) throw error
      showNotice('success', `Solicitud de ${req.full_name || req.email} rechazada.`)
      await loadRequests()
    } catch (err) {
      showNotice('error', `Error al rechazar: ${err.message}`)
    }
  }

  function handlePresetChange(presetKey) {
    setCollabForm((prev) => ({
      ...prev,
      preset: presetKey,
      permissions: { ...ROLE_PRESETS[presetKey].permissions },
    }))
  }

  function toggleModulePermission(modKey) {
    setCollabForm((prev) => ({
      ...prev,
      preset: 'custom',
      permissions: {
        ...prev.permissions,
        [modKey]: !prev.permissions[modKey],
      },
    }))
  }

  async function handleSaveCollaborator(e) {
    e.preventDefault()
    if (!isAdmin) return
    if (!collabForm.email.trim()) {
      showNotice('error', 'Ingresa el correo del colaborador.')
      return
    }
    setSavingCollab(true)
    try {
      const roleTarget = ROLE_PRESETS[collabForm.preset]?.roleCode || 'employee'
      const { data: roleRow } = await supabase
        .from('roles')
        .select('id')
        .eq('code', roleTarget)
        .maybeSingle()

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: collabForm.full_name.trim() || undefined,
          role_id: roleRow?.id || undefined,
          permissions: collabForm.permissions,
          status: 'active',
          updated_at: new Date().toISOString(),
        })
        .eq('email', collabForm.email.trim().toLowerCase())

      if (error) throw error
      showNotice('success', 'Permisos del colaborador actualizados.')
      setCollabForm({
        full_name: '',
        email: '',
        phone: '',
        preset: 'analyst',
        permissions: { ...ROLE_PRESETS.analyst.permissions },
      })
    } catch (err) {
      showNotice('error', err.message || 'No se pudo autorizar el colaborador.')
    } finally {
      setSavingCollab(false)
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault()
    if (!user?.id) return
    setSavingProfile(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: profileName.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
      if (error) throw error
      showNotice('success', 'Tu perfil fue actualizado.')
    } catch (err) {
      showNotice('error', err.message || 'No se pudo actualizar el perfil.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleUpdatePassword(e) {
    e.preventDefault()
    if (newPassword.length < 6) {
      showNotice('error', 'La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      showNotice('error', 'Las contraseñas no coinciden.')
      return
    }
    setSavingPassword(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setNewPassword('')
      setConfirmPassword('')
      showNotice('success', 'Contraseña actualizada correctamente.')
    } catch (err) {
      showNotice('error', err.message || 'No se pudo cambiar la contraseña.')
    } finally {
      setSavingPassword(false)
    }
  }

  const supportUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hola FIIRMAOSHPA, solicito soporte desde mi cuenta (${user?.email || 'Usuario'}).`
  )}`

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isAdmin ? 'Configuración del Sistema' : 'Ajustes y Perfil'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAdmin
              ? 'Parámetros generales, representante legal, solicitudes de cuenta y permisos de colaboradores'
              : 'Administra tu perfil personal, contraseña y preferencias de visualización'}
          </p>
        </div>
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
        >
          <MessageCircle size={14} /> WhatsApp Soporte
        </a>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {notice.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{notice.text}</span>
        </div>
      )}

      {isAdmin && (
        <div className="flex flex-wrap gap-5 border-b border-slate-200 text-xs font-semibold">
          {[
            { id: 'general', label: 'General y Representante Legal' },
            { id: 'requests', label: 'Solicitudes de Cuenta' },
            { id: 'collaborators', label: 'Colaboradores y Permisos' },
            { id: 'preferences', label: 'Preferencias de Usuario' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'border-amber-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Pestaña 1: General y Representante Legal (SOLO ADMIN) */}
      {isAdmin && activeTab === 'general' && (
        <form
          onSubmit={handleSaveGeneral}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Posición de Banners Publicitarios
            </label>
            <input
              type="text"
              value={generalForm.banner_position}
              onChange={(e) => setGeneralForm({ ...generalForm, banner_position: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Representante Legal — Nombre
              </label>
              <input
                type="text"
                value={generalForm.legal_rep_name}
                onChange={(e) => setGeneralForm({ ...generalForm, legal_rep_name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Representante Legal — Cargo
              </label>
              <input
                type="text"
                value={generalForm.legal_rep_title}
                onChange={(e) => setGeneralForm({ ...generalForm, legal_rep_title: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Cédula / Documento Representante
              </label>
              <input
                type="text"
                value={generalForm.legal_rep_doc}
                onChange={(e) => setGeneralForm({ ...generalForm, legal_rep_doc: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Dirección Representante
              </label>
              <input
                type="text"
                value={generalForm.legal_rep_address}
                onChange={(e) => setGeneralForm({ ...generalForm, legal_rep_address: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingGeneral}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-900 cursor-pointer disabled:opacity-60"
              style={{ background: '#C5A059' }}
            >
              <Save size={14} /> {savingGeneral ? 'Guardando...' : 'Guardar Configuración'}
            </button>
          </div>
        </form>
      )}

      {/* Pestaña 2: Solicitudes de Cuenta (SOLO ADMIN) */}
      {isAdmin && activeTab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Solicitudes de Cuenta</h2>
              <p className="text-xs text-slate-500">
                Aprueba o rechaza solicitudes enviadas desde el registro
              </p>
            </div>
            <button
              type="button"
              onClick={loadRequests}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="Actualizar solicitudes"
            >
              <RefreshCw size={14} className={loadingRequests ? 'animate-spin' : ''} />
            </button>
          </div>

          {requests.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No hay solicitudes registradas.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {req.full_name || req.email}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                        {req.requested_role || 'other'}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded uppercase ${
                          req.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-700'
                            : req.status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'Aprobada'
                          : req.status === 'rejected'
                          ? 'Rechazada'
                          : 'Pendiente'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {req.email} {req.phone ? `· ${req.phone}` : ''}
                    </p>
                    {req.notes && (
                      <p className="text-[11px] text-slate-400 mt-0.5">Detalle: {req.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApproveRequest(req)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      <UserCheck size={13} /> Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectRequest(req)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                    >
                      <UserX size={13} /> Rechazar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pestaña 3: Colaboradores y Permisos (SOLO ADMIN) */}
      {isAdmin && activeTab === 'collaborators' && (
        <form
          onSubmit={handleSaveCollaborator}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-amber-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Crear Colaborador y Asignar Permisos
              </h2>
              <p className="text-xs text-slate-500">
                Define el nivel de confianza y marca exactamente a qué módulos podrá acceder
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="Ej. María Gómez"
              value={collabForm.full_name}
              onChange={(e) => setCollabForm({ ...collabForm, full_name: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="email"
              placeholder="colaborador@fiirmaoshpa.com"
              value={collabForm.email}
              onChange={(e) => setCollabForm({ ...collabForm, email: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="+55 11 99999-9999"
              value={collabForm.phone}
              onChange={(e) => setCollabForm({ ...collabForm, phone: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Perfil / Nivel de Confianza</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(ROLE_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handlePresetChange(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    collabForm.preset === key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Módulos habilitados para este colaborador
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MODULE_OPTIONS.map((mod) => {
                const checked = Boolean(collabForm.permissions[mod.key])
                return (
                  <label
                    key={mod.key}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      checked
                        ? 'bg-amber-50 border-amber-400 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModulePermission(mod.key)}
                      className="accent-amber-600"
                    />
                    {mod.label}
                  </label>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingCollab}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-900 cursor-pointer disabled:opacity-60"
              style={{ background: '#C5A059' }}
            >
              <Shield size={14} /> {savingCollab ? 'Guardando...' : 'Autorizar Colaborador'}
            </button>
          </div>
        </form>
      )}

      {/* Pestaña 4 (y ÚNICA vista para CLIENTE): Perfil, Contraseña y Preferencias */}
      {(isClient || activeTab === 'preferences') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Mi Perfil */}
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <User size={16} className="text-amber-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Mi Perfil</h2>
                <p className="text-xs text-slate-500">Actualiza tu información básica de cuenta</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre completo
              </label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-900 cursor-pointer disabled:opacity-60"
                style={{ background: '#C5A059' }}
              >
                <Save size={14} /> {savingProfile ? 'Guardando...' : 'Guardar Perfil'}
              </button>
            </div>
          </form>

          {/* Seguridad / Contraseña */}
          <form
            onSubmit={handleUpdatePassword}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-amber-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Seguridad y Contraseña</h2>
                <p className="text-xs text-slate-500">Cambia tu clave de acceso cuando lo necesites</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nueva contraseña
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Confirmar nueva contraseña
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la contraseña"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer disabled:opacity-60"
              >
                <Lock size={14} /> {savingPassword ? 'Actualizando...' : 'Actualizar Contraseña'}
              </button>
            </div>
          </form>

          {/* Preferencias de visualización */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Sliders size={16} className="text-amber-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Preferencias de Visualización</h2>
                <p className="text-xs text-slate-500">Ajusta el portal a tu comodidad</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Idioma</label>
                <select
                  value={preferences?.language || 'es'}
                  onChange={(e) => updatePreferences({ language: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="es">Español</option>
                  <option value="pt">Português</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tamaño de texto
                </label>
                <select
                  value={preferences?.font_size || 'normal'}
                  onChange={(e) => updatePreferences({ font_size: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="normal">Normal</option>
                  <option value="large">Grande</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
