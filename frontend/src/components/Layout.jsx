import { NavLink, useNavigate, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, Users, TrendingUp, CreditCard,
  PhoneCall, Landmark, Briefcase, Bot, BarChart3,
  Shield, Settings, LogOut, Bell, ChevronDown,
  Menu, X, User, LayoutList, Upload as UploadIcon, Megaphone, MessageCircle
} from 'lucide-react'
import { clsx } from 'clsx'
import useAuthStore from '@/store/auth'
import { useState, useRef, useEffect, useCallback } from 'react'
import { supabase, db } from '@/lib/supabase'
import CurrencyTicker from '@/components/CurrencyTicker'
import BannerCarousel from '@/components/BannerCarousel'

const WHATSAPP_NUMBER = '5511945499699' // Reemplaza por el número oficial de WhatsApp de la financiera (sin + ni espacios)

function buildWhatsAppUrl(phone, text) {
  const cleanPhone = String(phone || WHATSAPP_NUMBER).replace(/\D/g, '') || WHATSAPP_NUMBER
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
}

const NAV = [
  { to: '/dashboard',   icon: LayoutDashboard, label: 'Dashboard',      module: 'dashboard'   },
  { to: '/clients',     icon: Users,           label: 'Clientes',       module: 'clients',     staffOnly: true },
  { to: '/investments', icon: TrendingUp,      label: 'Inversiones',    module: 'investments' },
  { to: '/loans',       icon: CreditCard,      label: 'Préstamos',      module: 'loans'       },
  { to: '/cartera',     icon: LayoutList,      label: 'Cartera',        module: 'loans',       staffOnly: true },
  { to: '/collections', icon: PhoneCall,       label: 'Cobranza',       module: 'collections', staffOnly: true },
  { to: '/cash',        icon: Landmark,        label: 'Caja',           module: 'cash',        staffOnly: true },
  { to: '/employees',   icon: Briefcase,       label: 'Empleados',      module: 'employees',   staffOnly: true },
  { to: '/import',      icon: UploadIcon,      label: 'Importar',       module: 'loans',       staffOnly: true },
  { to: '/advertising', icon: Megaphone,       label: 'Publicidad',     module: 'advertising'                },
  { to: '/ai',          icon: Bot,             label: 'FIIRMAOSHPA AI', module: 'ai',          staffOnly: true },
  { to: '/reports',     icon: BarChart3,       label: 'Reportes',       module: 'reports',     staffOnly: true },
  { to: '/audit',       icon: Shield,          label: 'Auditoría',      module: 'audit',       staffOnly: true },
  { to: '/settings',    icon: Settings,        label: 'Configuración',  module: 'settings',    staffOnly: true },
]

function NotificationDropdown({ user, companyId }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [clientId, setClientId] = useState(user?.client?.id || null)
  const ref = useRef(null)
  const navigate = useNavigate()
  const isClient = user?.role?.code === 'client'

  useEffect(() => {
    setClientId(user?.client?.id || null)
    if (isClient && !user?.client?.id && user?.id) {
      db.getClientByUserId(user.id, user?.email)
        .then(c => { if (c?.id) setClientId(c.id) })
        .catch(() => {})
    }
  }, [isClient, user?.id, user?.email, user?.client?.id])

  const loadAlerts = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    const list = []
    try {
      if (isClient) {
        if (clientId) {
          const [{ data: myApps }, { data: myLoans }, { data: myInvs }] = await Promise.all([
            supabase
              .from('loan_applications')
              .select('id, application_code, status, amount_requested, currency')
              .eq('company_id', companyId)
              .eq('client_id', clientId)
              .order('created_at', { ascending: false })
              .limit(5),
            supabase
              .from('loans')
              .select('id, loan_code, status, balance_total, days_overdue, currency')
              .eq('company_id', companyId)
              .eq('client_id', clientId)
              .order('created_at', { ascending: false })
              .limit(5),
            supabase
              .from('investments')
              .select('id, investment_code, status, current_balance, currency')
              .eq('company_id', companyId)
              .eq('client_id', clientId)
              .order('created_at', { ascending: false })
              .limit(5),
          ])

          ;(myApps || []).forEach(app => list.push({
            id: `myapp-${app.id}`,
            badge: `Solicitud ${app.status || ''}`.trim(),
            label: `${app.application_code || 'Préstamo'}: ${Number(app.amount_requested || 0).toLocaleString('en-US')} ${app.currency || 'DOP'}`,
            to: '/loans',
          }))

          ;(myLoans || []).forEach(ln => list.push({
            id: `myloan-${ln.id}`,
            badge: ln.status === 'overdue' ? `Atraso (${ln.days_overdue || 0}d)` : (ln.status || 'Préstamo'),
            label: `${ln.loan_code || 'Préstamo'} — Saldo: ${Number(ln.balance_total || 0).toLocaleString('en-US')} ${ln.currency || 'DOP'}`,
            to: '/loans',
          }))

          ;(myInvs || []).forEach(iv => list.push({
            id: `myinv-${iv.id}`,
            badge: iv.status || 'Inversión',
            label: `${iv.investment_code || 'Inversión'} — Balance: ${Number(iv.current_balance || 0).toLocaleString('en-US')} ${iv.currency || 'DOP'}`,
            to: '/investments',
          }))
        }

        if (user?.email) {
          const { data: myBanners } = await supabase
            .from('ad_banners')
            .select('id, company_name, advertiser_name, status, payment_status')
            .eq('advertiser_email', user.email)
            .order('created_at', { ascending: false })
            .limit(5)

          ;(myBanners || []).forEach(bn => list.push({
            id: `myad-${bn.id}`,
            badge: `${bn.status || 'pendiente'} / ${bn.payment_status || 'pendiente'}`,
            label: `Anuncio: ${bn.company_name || bn.advertiser_name}`,
            to: '/advertising',
          }))
        }
      } else {
        const [
          { data: prospectClients },
          { data: pendingAds },
          { data: pendingLoans },
          { data: pendingApprovals },
          { data: overdueLoans },
        ] = await Promise.all([
          supabase
            .from('clients')
            .select('id, client_code, first_name, last_name, status')
            .eq('company_id', companyId)
            .in('status', ['prospect', 'Prospecto'])
            .order('created_at', { ascending: false })
            .limit(8),
          supabase
            .from('ad_banners')
            .select('id, advertiser_name, company_name, status')
            .in('status', ['pending', 'Pendiente'])
            .limit(5),
          supabase
            .from('loan_applications')
            .select('id, application_code, status')
            .eq('company_id', companyId)
            .in('status', ['pending', 'submitted', 'in_review', 'Pendiente'])
            .limit(5),
          supabase
            .from('approval_requests')
            .select('id, status')
            .in('status', ['pending', 'Pendiente'])
            .limit(5),
          supabase
            .from('loans')
            .select('id, loan_code, status, days_overdue')
            .eq('company_id', companyId)
            .in('status', ['overdue', 'defaulted', 'mora', 'En mora'])
            .limit(5),
        ])

        ;(prospectClients || []).forEach(c => {
          const fullName = `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.client_code || 'Cliente'
          list.push({
            id: `prospect-${c.id}`,
            badge: 'Prospecto',
            label: `${fullName}${c.client_code ? ` (${c.client_code})` : ''}`,
            to: '/clients',
          })
        })

        ;(pendingAds || []).forEach(a => list.push({
          id: `ad-${a.id}`,
          badge: 'Publicidad',
          label: `Solicitud: ${a.company_name || a.advertiser_name}`,
          to: '/advertising',
        }))

        ;(pendingLoans || []).forEach(l => list.push({
          id: `loan-${l.id}`,
          badge: 'Préstamo',
          label: l.application_code ? `Solicitud ${l.application_code}` : 'Solicitud de préstamo pendiente',
          to: '/loans',
        }))

        ;(pendingApprovals || []).forEach(ap => list.push({
          id: `ap-${ap.id}`,
          badge: 'Aprobación',
          label: 'Solicitud pendiente de aprobación',
          to: '/investments',
        }))

        ;(overdueLoans || []).forEach(ov => list.push({
          id: `ov-${ov.id}`,
          badge: 'Cobranza',
          label: ov.loan_code ? `${ov.loan_code} (${ov.days_overdue || 0}d mora)` : 'Préstamo en mora requiere atención',
          to: '/collections',
        }))
      }
    } catch (err) {
      console.error('Error cargando alertas:', err)
    }
    setItems(list)
    setLoading(false)
  }, [companyId, isClient, clientId, user?.email])

  useEffect(() => {
    loadAlerts()

    const channel = supabase
      .channel(`hpa-realtime-alerts-${companyId}-${user?.id || 'anon'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loan_applications' }, () => loadAlerts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, () => loadAlerts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'investments' }, () => loadAlerts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ad_banners' }, () => loadAlerts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, () => loadAlerts())
      .subscribe()

    function handleOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      supabase.removeChannel(channel)
    }
  }, [loadAlerts, companyId, user?.id])

  const waSupportUrl = buildWhatsAppUrl(
    WHATSAPP_NUMBER,
    `Hola FIIRMAOSHPA, soy ${user?.full_name || user?.email || 'Usuario'} (${user?.client?.client_code || 'Portal'}). Necesito asistencia sobre mi operación en la plataforma.`
  )

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) loadAlerts()
        }}
        className="relative p-2 rounded-lg transition-colors cursor-pointer"
        style={{ color: 'rgba(255,255,255,0.65)' }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--dark-700)'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        aria-label="Notificaciones"
      >
        <Bell size={17} />
        {items.length > 0 && (
          <span
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full border-2"
            style={{ background: '#EF4444', borderColor: 'var(--dark-900)' }}
          />
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 rounded-xl shadow-2xl z-50 overflow-hidden border"
          style={{ background: 'var(--dark-800)', borderColor: 'var(--dark-border)', width: '21rem' }}
        >
          <div
            className="px-4 py-2.5 flex items-center justify-between"
            style={{ background: 'var(--dark-900)', borderBottom: '1px solid var(--dark-border)' }}
          >
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--gold-primary)' }}>
              {isClient ? `Mis Alertas (${items.length})` : `Notificaciones (${items.length})`}
            </span>
            <div className="flex items-center gap-2">
              <a
                href={waSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold px-2 py-0.5 rounded inline-flex items-center gap-1"
                style={{ background: 'rgba(34,197,94,0.16)', color: '#4ADE80' }}
              >
                <MessageCircle size={11} /> WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs cursor-pointer"
                style={{ color: 'rgba(255,255,255,0.45)' }}
              >
                Cerrar
              </button>
            </div>
          </div>

          <div className="p-2 max-h-72 overflow-y-auto space-y-1">
            {loading ? (
              <p className="text-xs text-center py-4" style={{ color: 'rgba(255,255,255,0.45)' }}>
                Consultando en tiempo real...
              </p>
            ) : items.length === 0 ? (
              <p className="text-xs text-center py-4" style={{ color: 'rgba(255,255,255,0.45)' }}>
                {isClient ? 'No tienes movimientos o avisos pendientes' : 'No hay solicitudes pendientes'}
              </p>
            ) : (
              items.map(it => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => {
                    navigate(it.to)
                    setOpen(false)
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-colors text-left cursor-pointer"
                  style={{ color: 'rgba(255,255,255,0.85)' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--dark-700)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <span className="text-xs font-medium truncate">{it.label}</span>
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0"
                    style={{ background: 'var(--gold-dim)', color: 'var(--gold-primary)' }}
                  >
                    {it.badge}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function ProfileDropdown({ user, onLogout }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const isClient = user?.role?.code === 'client'

  useEffect(() => {
    function handle(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  const initials = user?.full_name
    ?.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'U'

  const profileMenuItems = isClient
    ? [
        { icon: CreditCard, label: 'Mis Préstamos', sub: 'Solicitar y ver cuotas', to: '/loans' },
        { icon: TrendingUp, label: 'Mis Inversiones', sub: 'Depositar y ver rendimientos', to: '/investments' },
        { icon: Megaphone,  label: 'Mi Publicidad', sub: 'Solicitar espacios y anuncios', to: '/advertising' },
      ]
    : [
        { icon: User,     label: 'Mi Perfil',     sub: 'Ver perfil de empleado', to: '/employees' },
        { icon: Settings, label: 'Configuración', sub: 'Parámetros del sistema',  to: '/settings'  },
        { icon: Shield,   label: 'Auditoría',     sub: 'Historial de acciones',   to: '/audit'     },
      ]

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
      >
        <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
          style={{ background: 'var(--gold-primary)', color: 'var(--dark-900)' }}>
          {initials}
        </div>
        <div className="hidden md:block text-left">
          <p className="text-sm font-semibold leading-tight" style={{ color: 'rgba(255,255,255,0.9)' }}>
            {user?.full_name?.split(' ')[0]}
          </p>
          <p className="text-2xs leading-tight" style={{ color: 'var(--gold-primary)' }}>
            {user?.role?.name || (isClient ? 'Cliente' : 'Super Admin')}
          </p>
        </div>
        <ChevronDown size={13} className={`hidden md:block transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: 'rgba(255,255,255,0.4)' }} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 rounded-xl shadow-2xl z-50 overflow-hidden border"
          style={{ background: 'var(--dark-800)', borderColor: 'var(--dark-border)', width: '17rem' }}>
          <div className="p-4" style={{ background: 'var(--dark-900)', borderBottom: '1px solid var(--dark-border)' }}>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0"
                style={{ background: 'var(--gold-primary)', color: 'var(--dark-900)' }}>
                {initials}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm leading-tight truncate" style={{ color: 'rgba(255,255,255,0.95)' }}>
                  {user?.full_name}
                </p>
                <p className="text-xs leading-tight mt-0.5" style={{ color: 'var(--gold-primary)' }}>
                  {user?.role?.name || (isClient ? 'Cliente' : 'Super Administrador')}
                </p>
                <p className="text-2xs leading-tight truncate" style={{ color: 'rgba(255,255,255,0.3)' }}>
                  {user?.email}
                </p>
                {user?.client?.client_code && (
                  <p className="text-2xs leading-tight truncate mt-0.5" style={{ color: '#4ADE80' }}>
                    Código: {user.client.client_code}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="px-4 py-2.5" style={{ borderBottom: '1px solid var(--dark-border)' }}>
            <p className="text-2xs uppercase tracking-wider font-bold mb-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Empresa</p>
            <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.8)' }}>{user?.company?.name || 'FIIRMAOSHPA'}</p>
            <p className="text-2xs" style={{ color: 'rgba(255,255,255,0.4)' }}>{user?.branch?.name || 'Sede Principal'}</p>
          </div>
          <div className="p-2">
            {profileMenuItems.map(item => (
              <button key={item.to}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-left"
                style={{ color: 'rgba(255,255,255,0.7)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--dark-700)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                onClick={() => { navigate(item.to); setOpen(false) }}>
                <item.icon size={14} style={{ color: 'var(--gold-primary)' }} />
                <div>
                  <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.85)' }}>{item.label}</p>
                  <p className="text-2xs" style={{ color: 'rgba(255,255,255,0.35)' }}>{item.sub}</p>
                </div>
              </button>
            ))}
          </div>
          <div className="p-2" style={{ borderTop: '1px solid var(--dark-border)' }}>
            <button onClick={() => { onLogout(); setOpen(false) }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-left"
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <LogOut size={14} className="text-red-400" />
              <p className="text-sm font-medium text-red-400">Cerrar Sesión</p>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Sidebar({ open, onClose, bannerPosition }) {
  const { user, logout, hasPermission } = useAuthStore()
  const navigate = useNavigate()
  const isClient = user?.role?.code === 'client'

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  const initials = user?.full_name
    ?.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'U'

  const waUrl = buildWhatsAppUrl(
    WHATSAPP_NUMBER,
    `Hola FIIRMAOSHPA, soy ${user?.full_name || user?.email || 'Cliente'} (${user?.client?.client_code || 'Portal'}). Deseo coordinar/confirmar una operación.`
  )

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 lg:hidden" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose} />
      )}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 flex flex-col z-40 transition-transform duration-300 sidebar-dark',
          'lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        style={{ width: '240px' }}
      >
        <div className="px-4 py-5" style={{ borderBottom: '1px solid var(--dark-border)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ background: 'var(--gold-dim)', border: '1px solid var(--gold-primary)', padding: '2px' }}>
                <img
                  src="https://ylodmopafxauvwurfweh.supabase.co/storage/v1/object/public/documents/Logo/a0000000-0000-4000-8000-000000000001/Gemini_Generated_Image_60043y60043y6004.png"
                  alt="FIIRMAOSHPA"
                  className="w-full h-full object-contain"
                  onError={e => { e.target.style.display='none' }}
                />
              </div>
              <div>
                <p className="font-bold text-sm leading-tight" style={{ color: 'var(--gold-primary)' }}>FIIRMAOSHPA</p>
                <p className="text-2xs leading-tight" style={{ color: 'rgba(255,255,255,0.3)' }}>v4 Enterprise</p>
              </div>
            </div>
            <button onClick={onClose} className="lg:hidden p-1 rounded" style={{ color: 'rgba(255,255,255,0.4)' }}>
              <X size={16} />
            </button>
          </div>
          <div className="gold-bar mt-4" style={{ opacity: 0.4 }} />
        </div>

        {!isClient && bannerPosition === 'sidebar' && (
          <div className="px-3 pt-3">
            <BannerCarousel position="sidebar" />
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV.map(({ to, icon: Icon, label, module, staffOnly }) => {
            if (staffOnly && isClient) return null
            if (module !== 'dashboard' && !hasPermission(module)) return null
            return (
              <NavLink key={to} to={to} onClick={onClose}
                className={({ isActive }) => clsx('sidebar-link', isActive && 'active')}>
                <Icon className="icon" />
                <span>{label}</span>
              </NavLink>
            )
          })}

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="sidebar-link"
            style={{ color: '#4ADE80' }}
          >
            <MessageCircle className="icon" />
            <span>WhatsApp Directo</span>
          </a>
        </nav>

        <div className="px-3 py-4" style={{ borderTop: '1px solid var(--dark-border)' }}>
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg mb-2" style={{ background: 'var(--dark-700)' }}>
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
              style={{ background: 'var(--gold-primary)', color: 'var(--dark-900)' }}>
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate" style={{ color: 'rgba(255,255,255,0.9)' }}>{user?.full_name}</p>
              <p className="text-2xs truncate" style={{ color: 'var(--gold-primary)' }}>{user?.role?.name || 'Super Admin'}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="sidebar-link w-full"
            style={{ color: 'rgba(239,68,68,0.7)' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#EF4444'; e.currentTarget.style.background = 'rgba(239,68,68,0.08)' }}
            onMouseLeave={e => { e.currentTarget.style.color = 'rgba(239,68,68,0.7)'; e.currentTarget.style.background = 'transparent' }}>
            <LogOut className="icon" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  )
}

function Header({ onMenuToggle, bannerPosition }) {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <header className="fixed top-0 right-0 z-30 flex items-center justify-between px-4 md:px-6 header-dark"
      style={{ left: 'var(--sidebar-width)', height: 'var(--header-height)' }}>
      <button onClick={onMenuToggle} className="lg:hidden p-2 rounded-lg transition-colors"
        style={{ color: 'rgba(255,255,255,0.6)' }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--dark-700)'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
        <Menu size={20} />
      </button>
      <div className="hidden lg:flex items-center gap-4 flex-1 min-w-0 mx-4">
        <p className="text-xs flex-shrink-0" style={{ color: 'rgba(255,255,255,0.35)' }}>
          {new Date().toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
        <div className="w-px h-4 flex-shrink-0" style={{ background: 'var(--dark-border)' }} />
        <CurrencyTicker />
        {bannerPosition === 'header' && (
          <div className="flex-1 min-w-0 max-w-md">
            <BannerCarousel position="header" />
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 ml-auto">
        <NotificationDropdown user={user} companyId={companyId} />
        <div className="w-px h-5 hidden md:block" style={{ background: 'var(--dark-border)' }} />
        <ProfileDropdown user={user} onLogout={handleLogout} />
      </div>
    </header>
  )
}

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [bannerPosition, setBannerPosition] = useState('footer')
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase
          .from('system_config')
          .select('value')
          .eq('company_id', companyId)
          .eq('key', 'banner_position')
          .maybeSingle()
        if (data?.value) setBannerPosition(data.value)
      } catch (e) { console.error(e) }
    })()
  }, [companyId])

  return (
    <div className="min-h-screen bg-hpa-slate-2">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} bannerPosition={bannerPosition} />
      <div className="transition-all duration-300 lg:ml-[240px]" style={{ paddingTop: 'var(--header-height)' }}>
        <Header onMenuToggle={() => setSidebarOpen(!sidebarOpen)} bannerPosition={bannerPosition} />
        <main className="p-4 md:p-6 space-y-4">
          {bannerPosition === 'dashboard_top' && <BannerCarousel position="dashboard_top" />}
          <Outlet />
          {bannerPosition === 'footer' && <BannerCarousel position="footer" />}
        </main>
      </div>
    </div>
  )
}
