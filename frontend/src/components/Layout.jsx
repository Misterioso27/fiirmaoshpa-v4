import { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  TrendingUp,
  Landmark,
  PhoneCall,
  Wallet,
  UserCheck,
  Megaphone,
  Bot,
  BarChart3,
  ShieldCheck,
  Upload,
  Settings,
  LogOut,
  Menu,
  X,
  MessageCircle,
} from 'lucide-react'
import { clsx } from 'clsx'
import useAuthStore from '@/store/auth'
import CurrencyTicker from '@/components/CurrencyTicker'
import NotificationBell from '@/components/NotificationBell'

const WHATSAPP_NUMBER = '5511945499699'

const NAV_ITEMS = [
  { to: '/dashboard',                 label: 'Dashboard',               icon: LayoutDashboard, module: 'dashboard' },
  { to: '/clients',                   label: 'Clientes',                icon: Users,           module: 'clients' },
  { to: '/investments',               label: 'Inversiones',             icon: TrendingUp,      module: 'investments' },
  { to: '/loans',                     label: 'Préstamos',               icon: Landmark,        module: 'loans' },
  { to: '/collections',               label: 'Cobranzas',               icon: PhoneCall,       module: 'collections' },
  { to: '/cash',                      label: 'Caja',                    icon: Wallet,          module: 'cash' },
  { to: '/employees',                 label: 'Empleados',               icon: UserCheck,       module: 'employees' },
  { to: '/advertising',               label: 'Publicidad / Anuncios',   icon: Megaphone,       module: 'advertising' },
  { to: '/ai-agents',                 label: 'Agentes IA',              icon: Bot,             module: 'ai' },
  { to: '/reports',                   label: 'Amortización / Reportes', icon: BarChart3,       module: 'reports' },
  { to: '/audit',                     label: 'Auditoría',               icon: ShieldCheck,     module: 'audit' },
  { to: '/import',                    label: 'Importar CSV',            icon: Upload,          module: 'settings' },
  { to: '/settings',                  label: 'Configuración',           icon: Settings,        module: 'settings' },
  { to: '/settings?tab=preferences',  label: 'Ajustes y Perfil',        icon: Settings,        module: 'client_settings', clientOnly: true },
]

function buildSupportWhatsAppUrl(user) {
  const who = user?.full_name || user?.email || 'Usuario'
  const branch = user?.branch?.name || 'Sede Principal'
  const msg = `Hola FIIRMAOSHPA, contacto operativo desde ${branch} (${who}).`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Layout() {
  const navigate = useNavigate()
  const { user, logout, hasPermission, preferences } = useAuthStore()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const isClient = (user?.role?.code || '').toLowerCase() === 'client'

  const allowedNav = NAV_ITEMS.filter((item) => {
    if (item.clientOnly) return isClient
    if (isClient && item.to === '/settings') return false
    return hasPermission(item.module, 'view')
  })

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  return (
    <div
      className={clsx(
        'min-h-screen flex bg-hpa-slate-1 text-hpa-slate-9',
        preferences?.font_size === 'large' && 'text-[15px]'
      )}
    >
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={clsx(
          'fixed lg:static inset-y-0 left-0 z-40 w-64 flex-shrink-0 flex flex-col transition-transform duration-200 border-r',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        style={{
          background: 'var(--dark-900)',
          borderColor: 'var(--dark-border)',
          color: '#FFFFFF',
        }}
      >
        <div
          className="h-14 px-4 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--dark-border)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs flex-shrink-0"
              style={{
                background: 'var(--gold-dim)',
                color: 'var(--gold-primary)',
                border: '1px solid rgba(212, 175, 55, 0.35)',
              }}
            >
              HPA
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{user?.company?.name || 'FIIRMAOSHPA'}</p>
              <p className="text-[11px] truncate" style={{ color: 'rgba(255,255,255,0.55)' }}>
                {user?.branch?.name || 'Sede Principal'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded hover:bg-white/10"
            aria-label="Cerrar menú"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {allowedNav.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    isActive ? 'font-semibold' : 'hover:bg-white/5'
                  )
                }
                style={({ isActive }) =>
                  isActive
                    ? {
                        background: 'var(--gold-dim)',
                        color: 'var(--gold-primary)',
                      }
                    : { color: 'rgba(255,255,255,0.75)' }
                }
              >
                <Icon size={15} className="flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div
          className="p-3 border-t space-y-2"
          style={{ borderColor: 'var(--dark-border)' }}
        >
          <a
            href={buildSupportWhatsAppUrl(user)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors"
            style={{ background: 'rgba(34,197,94,0.16)', color: '#4ADE80' }}
          >
            <MessageCircle size={14} /> WhatsApp Soporte
          </a>

          <div className="px-2 py-1">
            <p className="text-xs font-semibold truncate">{user?.full_name || user?.email}</p>
            <p className="text-[11px] truncate" style={{ color: 'rgba(255,255,255,0.55)' }}>
              {user?.role?.name || user?.role?.code || 'Usuario'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg text-xs font-medium hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-60"
            style={{ color: 'rgba(255,255,255,0.75)' }}
          >
            <LogOut size={14} /> {loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="h-14 px-4 border-b flex items-center justify-between gap-3 sticky top-0 z-20"
          style={{
            background: 'var(--dark-900)',
            borderColor: 'var(--dark-border)',
            color: '#FFFFFF',
          }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
              aria-label="Abrir menú"
            >
              <Menu size={18} />
            </button>
            <span className="text-xs font-semibold hidden sm:inline" style={{ color: 'rgba(255,255,255,0.7)' }}>
              {user?.company?.name || 'FIIRMAOSHPA'} · V4
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <CurrencyTicker />
            <NotificationBell />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
