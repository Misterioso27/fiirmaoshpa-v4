import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Users, TrendingUp, CreditCard, AlertTriangle,
  Megaphone, MessageCircle, Plus, ArrowRight
} from 'lucide-react'
import { supabase, db, fmt, fmtDate } from '@/lib/supabase'
import { StatusBadge, Empty, Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildWhatsAppUrl(text) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`
}

export default function Dashboard() {
  const { user } = useAuthStore()
  const navigate = useNavigate()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const isClient  = user?.role?.code === 'client'

  const [loading, setLoading] = useState(true)
  const [clientId, setClientId] = useState(user?.client?.id || null)
  const [stats, setStats] = useState({
    clientsCount: 0,
    loansCount: 0,
    investmentsCount: 0,
    overdueCount: 0,
    bannersCount: 0,
  })
  const [recentItems, setRecentItems] = useState([])

  useEffect(() => {
    setClientId(user?.client?.id || null)
    if (isClient && !user?.client?.id && user?.id) {
      db.getClientByUserId(user.id, user?.email)
        .then((c) => {
          if (c?.id) setClientId(c.id)
        })
        .catch(() => {})
    }
  }, [isClient, user?.id, user?.email, user?.client?.id])

  const loadDashboard = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      if (isClient) {
        let loansData = []
        let invsData = []
        let appsData = []
        let bannersData = []

        if (clientId) {
          const [{ data: lns }, { data: ivs }, { data: apps }] = await Promise.all([
            supabase
              .from('loans')
              .select('id, loan_code, balance_total, currency, status, created_at')
              .eq('company_id', companyId)
              .eq('client_id', clientId)
              .order('created_at', { ascending: false })
              .limit(10),
            supabase
              .from('investments')
              .select('id, investment_code, current_balance, principal_amount, currency, status, created_at')
              .eq('company_id', companyId)
              .eq('client_id', clientId)
              .order('created_at', { ascending: false })
              .limit(10),
            supabase
              .from('loan_applications')
              .select('id, application_code, amount_requested, currency, status, created_at')
              .eq('company_id', companyId)
              .eq('client_id', clientId)
              .order('created_at', { ascending: false })
              .limit(10),
          ])
          loansData = lns || []
          invsData = ivs || []
          appsData = apps || []
        }

        if (user?.email) {
          const { data: bns } = await supabase
            .from('ad_banners')
            .select('id, company_name, advertiser_name, status, created_at')
            .eq('advertiser_email', user.email)
            .order('created_at', { ascending: false })
            .limit(10)
          bannersData = bns || []
        }

        setStats({
          clientsCount: 1,
          loansCount: loansData.length + appsData.length,
          investmentsCount: invsData.length,
          overdueCount: loansData.filter((l) => l.status === 'overdue').length,
          bannersCount: bannersData.length,
        })

        const merged = [
          ...appsData.map((a) => ({
            id: `app-${a.id}`,
            code: a.application_code || 'Solicitud',
            title: `Solicitud de Préstamo (${fmt(a.amount_requested, a.currency || 'DOP')})`,
            status: a.status,
            date: a.created_at,
            to: '/loans',
          })),
          ...invsData.map((i) => ({
            id: `inv-${i.id}`,
            code: i.investment_code || 'Inversión',
            title: `Inversión (${fmt(i.current_balance ?? i.principal_amount, i.currency || 'DOP')})`,
            status: i.status,
            date: i.created_at,
            to: '/investments',
          })),
          ...bannersData.map((b) => ({
            id: `bn-${b.id}`,
            code: 'Publicidad',
            title: b.company_name || b.advertiser_name || 'Anuncio',
            status: b.status,
            date: b.created_at,
            to: '/advertising',
          })),
        ].slice(0, 8)

        setRecentItems(merged)
      } else {
        const [
          { count: clientsCount },
          { count: loansCount },
          { count: investmentsCount },
          { count: overdueCount },
          { count: bannersCount },
          { data: latestApps },
        ] = await Promise.all([
          supabase.from('clients').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
          supabase.from('loans').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
          supabase.from('investments').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
          supabase.from('loans').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'overdue'),
          supabase.from('ad_banners').select('*', { count: 'exact', head: true }),
          supabase
            .from('loan_applications')
            .select('id, application_code, amount_requested, currency, status, created_at, clients(first_name, last_name)')
            .eq('company_id', companyId)
            .order('created_at', { ascending: false })
            .limit(6),
        ])

        setStats({
          clientsCount: clientsCount || 0,
          loansCount: loansCount || 0,
          investmentsCount: investmentsCount || 0,
          overdueCount: overdueCount || 0,
          bannersCount: bannersCount || 0,
        })

        setRecentItems(
          (latestApps || []).map((a) => ({
            id: a.id,
            code: a.application_code || 'SOL',
            title: `${a.clients?.first_name || ''} ${a.clients?.last_name || ''}`.trim() || 'Solicitud de Préstamo',
            subtitle: fmt(a.amount_requested, a.currency || 'DOP'),
            status: a.status,
            date: a.created_at,
            to: '/loans',
          }))
        )
      }
    } catch (err) {
      console.error('Error en Dashboard:', err)
    }
    setLoading(false)
  }, [companyId, isClient, clientId, user?.email])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const waMessage = `Hola FIIRMAOSHPA, soy ${user?.full_name || user?.email || 'Usuario'} (${user?.client?.client_code || 'Portal'}). Necesito asistencia / confirmación.`

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">
            {isClient ? `Bienvenido, ${user?.full_name || 'Cliente'}` : 'Dashboard General'}
          </h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            {isClient
              ? 'Gestiona tus préstamos, inversiones, publicidad y contacto por WhatsApp'
              : 'Resumen operativo en tiempo real de clientes, cartera, inversiones y publicidad'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={buildWhatsAppUrl(waMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/loans')}
          >
            <Plus size={14} /> {isClient ? 'Solicitar Préstamo' : 'Ir a Préstamos'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card py-12 text-center">
          <Spinner size={22} className="mx-auto" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {!isClient && (
              <div className="card p-4 cursor-pointer hover:border-blue-300" onClick={() => navigate('/clients')}>
                <div className="flex items-center justify-between text-xs text-hpa-slate-5">
                  <span>Clientes</span>
                  <Users size={15} />
                </div>
                <p className="text-2xl font-bold text-hpa-slate-9 mt-2">{stats.clientsCount}</p>
              </div>
            )}

            <div className="card p-4 cursor-pointer hover:border-blue-300" onClick={() => navigate('/loans')}>
              <div className="flex items-center justify-between text-xs text-hpa-slate-5">
                <span>{isClient ? 'Mis Préstamos / Solicitudes' : 'Préstamos'}</span>
                <CreditCard size={15} />
              </div>
              <p className="text-2xl font-bold text-hpa-slate-9 mt-2">{stats.loansCount}</p>
            </div>

            <div className="card p-4 cursor-pointer hover:border-blue-300" onClick={() => navigate('/investments')}>
              <div className="flex items-center justify-between text-xs text-hpa-slate-5">
                <span>{isClient ? 'Mis Inversiones' : 'Inversiones'}</span>
                <TrendingUp size={15} />
              </div>
              <p className="text-2xl font-bold text-hpa-slate-9 mt-2">{stats.investmentsCount}</p>
            </div>

            <div className="card p-4 cursor-pointer hover:border-blue-300" onClick={() => navigate('/advertising')}>
              <div className="flex items-center justify-between text-xs text-hpa-slate-5">
                <span>{isClient ? 'Mi Publicidad' : 'Publicidad'}</span>
                <Megaphone size={15} />
              </div>
              <p className="text-2xl font-bold text-hpa-slate-9 mt-2">{stats.bannersCount}</p>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-hpa-slate-9">
                {isClient ? 'Actividad Reciente de tu Cuenta' : 'Últimas Solicitudes de Préstamo'}
              </h3>
              <button
                type="button"
                onClick={() => navigate(isClient ? '/loans' : '/loans')}
                className="text-xs text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                Ver todo <ArrowRight size={12} />
              </button>
            </div>

            {recentItems.length === 0 ? (
              <Empty
                icon={AlertTriangle}
                title="Sin actividad reciente"
                desc="Aquí aparecerán los movimientos y solicitudes más recientes."
              />
            ) : (
              <div className="divide-y">
                {recentItems.map((it) => (
                  <div
                    key={it.id}
                    onClick={() => navigate(it.to)}
                    className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-hpa-slate-1 px-2 rounded"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-hpa-slate-9 truncate">{it.title}</p>
                      <p className="text-xs text-hpa-slate-5">
                        {it.code} {it.subtitle ? `· ${it.subtitle}` : ''} · {fmtDate(it.date)}
                      </p>
                    </div>
                    <StatusBadge status={it.status || 'submitted'} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
