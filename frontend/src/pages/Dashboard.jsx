import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  Landmark,
  TrendingUp,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Plus,
  ArrowUpRight,
  BarChart3,
  PieChart,
  ExternalLink,
  Settings,
  FileSpreadsheet,
} from 'lucide-react'
import { supabase, fmt, fmtDate } from '@/lib/supabase'
import { Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildDashboardWhatsAppUrl(stats, isClient, user) {
  if (isClient) {
    const who = user?.full_name || user?.email || 'Cliente'
    const msg = `Hola FIIRMAOSHPA, consulta sobre mi cuenta (${who}): ${stats.loansCount} préstamos, ${stats.investmentsCount} inversiones.`
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
  }
  const msg = `Hola FIIRMAOSHPA, resumen del Dashboard General: ${stats.clientsCount} clientes, ${stats.loansCount} préstamos, ${stats.investmentsCount} inversiones y ${stats.adsCount} campañas.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

function buildAdWhatsAppUrl(ad) {
  const title = ad?.title || ad?.advertiser_name || ad?.space_name || 'Anuncio Activo'
  const msg = `Hola FIIRMAOSHPA, deseo información sobre: ${title}.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

function isActiveAd(ad) {
  if (!ad) return false
  const st = String(ad.status || ad.state || '').toLowerCase()
  if (['paused', 'pausado', 'cancelled', 'cancelado', 'inactive', 'inactivo', 'expired'].includes(st)) {
    return false
  }
  const today = new Date().toISOString().slice(0, 10)
  if (ad.end_date && String(ad.end_date).slice(0, 10) < today) {
    return false
  }
  return ['active', 'activo', 'approved', 'aprobado', 'published', 'publicado', ''].includes(st)
}

function DonutRing({ segments, centerLabel, centerSub }) {
  const radius = 58
  const circumference = 2 * Math.PI * radius
  const total = segments.reduce((acc, s) => acc + (Number(s.value) || 0), 0)

  let offsetAcc = 0

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-40 h-40 flex-shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
          <circle
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="16"
          />
          {total > 0 &&
            segments.map((seg) => {
              const val = Number(seg.value) || 0
              if (val <= 0) return null
              const fraction = val / total
              const dashLength = fraction * circumference
              const dashGap = Math.max(0, circumference - dashLength)
              const currentOffset = -offsetAcc
              offsetAcc += dashLength

              return (
                <circle
                  key={seg.label}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${dashLength} ${dashGap}`}
                  strokeDashoffset={currentOffset}
                  strokeLinecap="butt"
                />
              )
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
          <span className="text-lg font-bold text-slate-900 font-numeric leading-tight">
            {centerLabel}
          </span>
          <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wide mt-0.5">
            {centerSub}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => {
          const val = Number(seg.value) || 0
          const pct = total > 0 ? Math.round((val / total) * 100) : 0
          return (
            <div key={seg.label} className="flex items-center justify-between text-xs gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-medium text-slate-700 truncate">{seg.label}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 font-numeric">
                <span className="font-semibold text-slate-900">{val}</span>
                <span className="text-slate-400">({pct}%)</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ColumnBarChart({ bars }) {
  const maxVal = Math.max(1, ...bars.map((b) => Number(b.value) || 0))

  return (
    <div className="h-48 flex items-end justify-around gap-3 pt-6 pb-2 px-2 border-b border-slate-200">
      {bars.map((bar) => {
        const val = Number(bar.value) || 0
        const heightPct = Math.max(6, Math.round((val / maxVal) * 100))
        return (
          <div
            key={bar.label}
            className="flex-1 max-w-[84px] h-full flex flex-col items-center justify-end gap-1.5 group"
          >
            <span className="text-xs font-bold text-slate-800 font-numeric">
              {val}
            </span>
            <div className="w-full flex-1 flex items-end">
              <div
                className="w-full rounded-t-lg transition-all duration-300"
                style={{
                  height: `${heightPct}%`,
                  background: bar.gradient || bar.color,
                  minHeight: '8px',
                }}
                title={`${bar.label}: ${val}`}
              />
            </div>
            <span className="text-[11px] font-medium text-slate-600 truncate w-full text-center pt-1">
              {bar.label}
            </span>
          </div>
        )
      })}
    </div>
  )
}

async function fetchWithCompanyFallback(
  table,
  selectCols,
  companyId,
  extraFilterFn,
  allowGlobalFallback = true
) {
  let q = supabase.from(table).select(selectCols).limit(500)
  if (companyId) q = q.eq('company_id', companyId)
  if (extraFilterFn) q = extraFilterFn(q)

  const res = await q
  if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
    return res.data
  }

  if (!allowGlobalFallback) {
    return !res.error && Array.isArray(res.data) ? res.data : []
  }

  let qFallback = supabase.from(table).select(selectCols).limit(500)
  if (extraFilterFn) qFallback = extraFilterFn(qFallback)
  const fallbackRes = await qFallback
  return !fallbackRes.error && Array.isArray(fallbackRes.data) ? fallbackRes.data : []
}

export default function Dashboard() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const isClient = (user?.role?.code || '').toLowerCase() === 'client'
  const clientId = isClient ? user?.client?.id || null : null

  const [loading, setLoading] = useState(true)
  const [recentApps, setRecentApps] = useState([])
  const [activeBanners, setActiveBanners] = useState([])
  const [stats, setStats] = useState({
    clientsCount: 0,
    loansCount: 0,
    loanBalance: 0,
    investmentsCount: 0,
    investmentPrincipal: 0,
    adsCount: 0,
  })

  const loadDashboard = useCallback(async () => {
    setLoading(true)

    try {
      const clientFilter =
        isClient && clientId ? (q) => q.eq('client_id', clientId) : null

      const [clientsData, loansData, invsData, adsData, appsData] = await Promise.all([
        isClient
          ? Promise.resolve([])
          : fetchWithCompanyFallback('clients', 'id', companyId, null, true),
        isClient && !clientId
          ? Promise.resolve([])
          : fetchWithCompanyFallback(
              'loans',
              'id, principal_amount, balance_total, status, client_id',
              companyId,
              clientFilter,
              !isClient
            ),
        isClient && !clientId
          ? Promise.resolve([])
          : fetchWithCompanyFallback(
              'investments',
              'id, principal_amount, current_balance, status, client_id',
              companyId,
              clientFilter,
              !isClient
            ),
        fetchWithCompanyFallback('advertising_campaigns', '*', companyId, null, true),
        isClient && !clientId
          ? Promise.resolve([])
          : fetchWithCompanyFallback(
              'loan_applications',
              'id, application_code, requested_amount, currency, status, created_at, client_id, clients(first_name, last_name, full_name)',
              companyId,
              clientFilter,
              !isClient
            ),
      ])

      const loanBalance = loansData.reduce(
        (acc, l) => acc + (parseFloat(l.balance_total ?? l.principal_amount) || 0),
        0
      )
      const investmentPrincipal = invsData.reduce(
        (acc, i) => acc + (parseFloat(i.principal_amount ?? i.current_balance) || 0),
        0
      )

      const sortedApps = [...appsData].sort(
        (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
      )

      const liveAds = adsData.filter(isActiveAd)
      const dashboardPriorityAds = liveAds.filter((a) => {
        const text = `${a.space_name || ''} ${a.slot || ''} ${a.position || ''} ${a.title || ''}`.toLowerCase()
        return text.includes('dashboard') || text.includes('principal') || text.includes('banner')
      })

      setStats({
        clientsCount: isClient ? (clientId ? 1 : 0) : clientsData.length,
        loansCount: loansData.length,
        loanBalance,
        investmentsCount: invsData.length,
        investmentPrincipal,
        adsCount: liveAds.length,
      })

      setRecentApps(sortedApps.slice(0, 6))
      setActiveBanners(dashboardPriorityAds.length > 0 ? dashboardPriorityAds : liveAds)
    } catch (err) {
      console.error('Error cargando Dashboard:', err)
    }

    setLoading(false)
  }, [companyId, isClient, clientId])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const primaryBanner = activeBanners[0] || null

  const columnBars = useMemo(() => {
    if (isClient) {
      return [
        {
          label: 'Préstamos',
          value: stats.loansCount,
          gradient: 'linear-gradient(180deg, #1E3A5F 0%, #0D0D0D 100%)',
        },
        {
          label: 'Inversiones',
          value: stats.investmentsCount,
          gradient: 'linear-gradient(180deg, #10B981 0%, #047857 100%)',
        },
        {
          label: 'Anuncios',
          value: stats.adsCount,
          gradient: 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
        },
      ]
    }
    return [
      {
        label: 'Clientes',
        value: stats.clientsCount,
        gradient: 'linear-gradient(180deg, #D4AF6A 0%, #C9A84C 100%)',
      },
      {
        label: 'Préstamos',
        value: stats.loansCount,
        gradient: 'linear-gradient(180deg, #1E3A5F 0%, #0D0D0D 100%)',
      },
      {
        label: 'Inversiones',
        value: stats.investmentsCount,
        gradient: 'linear-gradient(180deg, #10B981 0%, #047857 100%)',
      },
      {
        label: 'Publicidad',
        value: stats.adsCount,
        gradient: 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
      },
    ]
  }, [stats, isClient])

  const ringSegments = useMemo(
    () => [
      { label: 'Préstamos', value: stats.loansCount, color: '#0D0D0D' },
      { label: 'Inversiones', value: stats.investmentsCount, color: '#C9A84C' },
      { label: 'Anuncios / Campañas', value: stats.adsCount, color: '#10B981' },
      { label: 'Solicitudes Recientes', value: recentApps.length, color: '#3B82F6' },
    ],
    [stats, recentApps.length]
  )

  const totalOperations =
    stats.loansCount + stats.investmentsCount + stats.adsCount + recentApps.length

  return (
    <div className="space-y-5 animate-fade-in">
      {primaryBanner && (
        <div
          className="rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap shadow-sm"
          style={{
            background: 'linear-gradient(90deg, #080808 0%, #141414 70%, #1F1A0C 100%)',
            border: '1px solid rgba(201, 168, 76, 0.45)',
            color: '#FFFFFF',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="px-2.5 py-1 rounded-lg text-xs font-bold flex-shrink-0"
              style={{
                background: 'rgba(201, 168, 76, 0.16)',
                color: '#D4AF6A',
                border: '1px solid rgba(201, 168, 76, 0.35)',
              }}
            >
              {primaryBanner.badge_text || 'ACTIVO'}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white truncate">
                  {primaryBanner.title || primaryBanner.advertiser_name || 'Anuncio Activo'}
                </span>
                {primaryBanner.subtitle && (
                  <span className="text-xs truncate" style={{ color: '#D4AF6A' }}>
                    · {primaryBanner.subtitle}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-white/70 truncate">
                {primaryBanner.space_name || 'Banner Principal'}
                {primaryBanner.amount ? ` · ${fmt(primaryBanner.amount, primaryBanner.currency || 'DOP')}` : ''}
                {primaryBanner.start_date || primaryBanner.end_date
                  ? ` · Vigencia: ${String(primaryBanner.start_date || '').slice(0, 10)} al ${String(primaryBanner.end_date || '').slice(0, 10)}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={buildAdWhatsAppUrl(primaryBanner)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm font-semibold"
              style={{ background: '#16A34A', color: '#FFFFFF' }}
            >
              <MessageCircle size={13} /> WhatsApp
            </a>
            <Link
              to="/advertising"
              className="btn btn-sm font-semibold"
              style={{ background: '#C9A84C', color: '#080808' }}
            >
              Publicidad <ExternalLink size={12} />
            </Link>
          </div>
        </div>
      )}

      {/* Encabezado */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {isClient ? 'Mi Portal de Cliente' : 'Dashboard General'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isClient
              ? 'Tus compromisos activos en préstamos, inversiones, anuncios, amortización y ajustes personales'
              : 'Resumen operativo en tiempo real de clientes, cartera, inversiones y publicidad'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="btn btn-ghost btn-sm"
            title="Actualizar métricas"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <a
            href={buildDashboardWhatsAppUrl(stats, isClient, user)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm text-emerald-700 border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>

          {isClient ? (
            <>
              <Link to="/reports" className="btn btn-ghost btn-sm border border-slate-200">
                <FileSpreadsheet size={14} /> Amortización
              </Link>
              <Link to="/settings?tab=preferences" className="btn btn-primary btn-sm">
                <Settings size={14} /> Ajustes y Perfil
              </Link>
            </>
          ) : (
            <Link to="/loans" className="btn btn-primary btn-sm">
              <Plus size={14} /> Ir a Préstamos
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card p-12 text-center">
          <Spinner size={24} className="mx-auto" />
        </div>
      ) : (
        <>
          {/* KPIs superiores */}
          <div className={`grid sm:grid-cols-2 ${isClient ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-4`}>
            {!isClient && (
              <Link to="/clients" className="card p-4 hover:border-amber-400/60 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Clientes</span>
                  <Users size={16} className="text-slate-400" />
                </div>
                <p className="text-2xl font-bold text-slate-900 font-numeric mt-2">
                  {stats.clientsCount}
                </p>
              </Link>
            )}

            <Link to="/loans" className="card p-4 hover:border-amber-400/60 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {isClient ? 'Mis Préstamos' : 'Préstamos'}
                </span>
                <Landmark size={16} className="text-slate-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-numeric mt-2">
                {stats.loansCount}
              </p>
              <p className="text-[11px] text-slate-500 font-numeric mt-1">
                Saldo: {fmt(stats.loanBalance, 'DOP')}
              </p>
            </Link>

            <Link to="/investments" className="card p-4 hover:border-amber-400/60 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {isClient ? 'Mis Inversiones' : 'Inversiones'}
                </span>
                <TrendingUp size={16} className="text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-numeric mt-2">
                {stats.investmentsCount}
              </p>
              <p className="text-[11px] text-emerald-700 font-numeric mt-1">
                Capital: {fmt(stats.investmentPrincipal, 'DOP')}
              </p>
            </Link>

            <Link to="/advertising" className="card p-4 hover:border-amber-400/60 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {isClient ? 'Anuncios Activos' : 'Publicidad'}
                </span>
                <Megaphone size={16} className="text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-numeric mt-2">
                {stats.adsCount}
              </p>
            </Link>
          </div>

          {/* Gráficos de Columnas y Anillo/Círculo */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <BarChart3 size={16} style={{ color: '#C9A84C' }} />
                    Métricas por Módulo (Columnas)
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isClient
                      ? 'Resumen visual de tus compromisos y anuncios'
                      : 'Comparativa visual de registros activos por área'}
                  </p>
                </div>
              </div>
              <ColumnBarChart bars={columnBars} />
            </div>

            <div className="card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <PieChart size={16} style={{ color: '#C9A84C' }} />
                    Distribución Operativa (Círculo / Anillo)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Proporción entre préstamos, inversiones, anuncios y solicitudes
                  </p>
                </div>
              </div>
              <div className="pt-2">
                <DonutRing
                  segments={ringSegments}
                  centerLabel={totalOperations}
                  centerSub="Registros"
                />
              </div>
            </div>
          </div>

          {/* Últimas Solicitudes de Préstamo */}
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {isClient ? 'Mis Solicitudes de Préstamo' : 'Últimas Solicitudes de Préstamo'}
              </h3>
              <Link
                to="/loans"
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                style={{ color: '#9C7B2E' }}
              >
                Ver todo <ArrowUpRight size={13} />
              </Link>
            </div>

            {recentApps.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                {isClient
                  ? 'No tienes solicitudes de préstamo registradas.'
                  : 'No hay solicitudes recientes registradas.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentApps.map((app) => {
                  const clientName =
                    app.clients?.full_name ||
                    [app.clients?.first_name, app.clients?.last_name].filter(Boolean).join(' ') ||
                    'Cliente'
                  const statusUpper = String(app.status || 'PENDING').toUpperCase()
                  const isApproved = ['APPROVED', 'DISBURSED', 'ACTIVE'].includes(statusUpper)

                  return (
                    <div
                      key={app.id}
                      className="py-3 flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {clientName}
                        </p>
                        <p className="text-xs text-slate-500 font-numeric">
                          {app.application_code || 'SOL'} · {fmt(app.requested_amount, app.currency || 'DOP')}
                          {app.created_at ? ` · ${fmtDate(app.created_at)}` : ''}
                        </p>
                      </div>

                      <span
                        className={`badge ${
                          isApproved ? 'badge-green' : 'badge-amber'
                        }`}
                      >
                        {statusUpper}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
