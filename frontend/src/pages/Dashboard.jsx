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
} from 'lucide-react'
import { supabase, fmt, fmtDate } from '@/lib/supabase'
import { Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildDashboardWhatsAppUrl(stats) {
  const msg = `Hola FIIRMAOSHPA, resumen del Dashboard General: ${stats.clientsCount} clientes, ${stats.loansCount} préstamos, ${stats.investmentsCount} inversiones y ${stats.adsCount} campañas.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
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

export default function Dashboard() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const isClient = user?.role?.code === 'client'
  const clientId = isClient ? user?.client?.id || null : null

  const [loading, setLoading] = useState(true)
  const [recentApps, setRecentApps] = useState([])
  const [stats, setStats] = useState({
    clientsCount: 0,
    loansCount: 0,
    loanBalance: 0,
    investmentsCount: 0,
    investmentPrincipal: 0,
    adsCount: 0,
    approvedAppsCount: 0,
    pendingAppsCount: 0,
  })

  const loadDashboard = useCallback(async () => {
    if (!companyId) return
    setLoading(true)

    try {
      let clientsQ = supabase
        .from('clients')
        .select('id', { count: 'exact', head: true })
        .eq('company_id', companyId)

      let loansQ = supabase
        .from('loans')
        .select('id, principal_amount, balance_total, status')
        .eq('company_id', companyId)

      let invsQ = supabase
        .from('investments')
        .select('id, principal_amount, current_balance, status')
        .eq('company_id', companyId)

      let adsQ = supabase
        .from('advertising_campaigns')
        .select('id', { count: 'exact', head: true })
        .eq('company_id', companyId)

      let appsQ = supabase
        .from('loan_applications')
        .select('id, application_code, requested_amount, currency, status, created_at, client_id, clients(first_name, last_name, full_name)')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(15)

      if (isClient && clientId) {
        loansQ = loansQ.eq('client_id', clientId)
        invsQ = invsQ.eq('client_id', clientId)
        appsQ = appsQ.eq('client_id', clientId)
      }

      const [
        { count: clientsCount },
        { data: loans },
        { data: invs },
        { count: adsCount },
        { data: apps },
      ] = await Promise.all([
        clientsQ,
        loansQ.limit(500),
        invsQ.limit(500),
        adsQ,
        appsQ,
      ])

      const lList = loans || []
      const iList = invs || []
      const aList = apps || []

      const loanBalance = lList.reduce(
        (acc, l) => acc + (parseFloat(l.balance_total ?? l.principal_amount) || 0),
        0
      )
      const investmentPrincipal = iList.reduce(
        (acc, i) => acc + (parseFloat(i.principal_amount ?? i.current_balance) || 0),
        0
      )

      const approvedAppsCount = aList.filter((a) =>
        ['approved', 'disbursed', 'active'].includes(String(a.status || '').toLowerCase())
      ).length
      const pendingAppsCount = aList.filter((a) =>
        ['submitted', 'in_review', 'pending'].includes(String(a.status || '').toLowerCase())
      ).length

      setStats({
        clientsCount: isClient ? (clientId ? 1 : 0) : clientsCount || 0,
        loansCount: lList.length,
        loanBalance,
        investmentsCount: iList.length,
        investmentPrincipal,
        adsCount: adsCount || 0,
        approvedAppsCount,
        pendingAppsCount,
      })

      setRecentApps(aList.slice(0, 6))
    } catch (err) {
      console.error('Error cargando Dashboard:', err)
    }

    setLoading(false)
  }, [companyId, isClient, clientId])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const columnBars = useMemo(
    () => [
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
    ],
    [stats]
  )

  const ringSegments = useMemo(
    () => [
      { label: 'Préstamos', value: stats.loansCount, color: '#0D0D0D' },
      { label: 'Inversiones', value: stats.investmentsCount, color: '#C9A84C' },
      { label: 'Campañas', value: stats.adsCount, color: '#10B981' },
      { label: 'Solicitudes Recientes', value: recentApps.length, color: '#3B82F6' },
    ],
    [stats, recentApps.length]
  )

  const totalOperations =
    stats.loansCount + stats.investmentsCount + stats.adsCount + recentApps.length

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Encabezado */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Dashboard General</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Resumen operativo en tiempo real de clientes, cartera, inversiones y publicidad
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
            href={buildDashboardWhatsAppUrl(stats)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm text-emerald-700 border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>

          {!isClient && (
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
          {/* 4 KPIs superiores */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link to={isClient ? '/dashboard' : '/clients'} className="card p-4 hover:border-amber-400/60 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Clientes</span>
                <Users size={16} className="text-slate-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-numeric mt-2">
                {stats.clientsCount}
              </p>
            </Link>

            <Link to="/loans" className="card p-4 hover:border-amber-400/60 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Préstamos</span>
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
                <span className="text-xs font-medium text-slate-500">Inversiones</span>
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
                <span className="text-xs font-medium text-slate-500">Publicidad</span>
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
                    Comparativa visual de registros activos por área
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
                    Proporción entre cartera, inversiones, campañas y solicitudes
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
              <h3 className="text-sm font-bold text-slate-900">Últimas Solicitudes de Préstamo</h3>
              <Link
                to="/loans"
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                style={{ color: '#9C7B2E' }}
              >
                Ver todo <ArrowUpRight size={13} />
              </Link>
            </div>

            {recentApps.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No hay solicitudes recientes registradas.</p>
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
