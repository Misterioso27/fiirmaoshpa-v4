import { useState, useEffect, useCallback } from 'react'
import { BarChart3, Download, MessageCircle, FileSpreadsheet } from 'lucide-react'
import { supabase, fmt } from '@/lib/supabase'
import { Empty, Spinner, Tabs } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildReportsWhatsAppUrl(summary) {
  const msg = `Hola FIIRMAOSHPA, reporte ejecutivo (${summary.activeLoans} préstamos activos, ${summary.activeInvestments} inversiones, ${summary.cashMovements} mov. de caja).`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Reports() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  const [tab, setTab] = useState('loans')
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState({
    activeLoans: 0,
    totalLoanBalance: 0,
    activeInvestments: 0,
    totalInvestmentPrincipal: 0,
    cashMovements: 0,
  })

  const loadReportData = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      const [{ data: loans }, { data: invs }, { data: cash }] = await Promise.all([
        supabase
          .from('loans')
          .select('id, loan_code, principal_amount, balance_total, currency, status, created_at, clients(first_name, last_name)')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('investments')
          .select('id, investment_code, principal_amount, current_balance, currency, status, created_at, clients(first_name, last_name)')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('cash_movements')
          .select('id, reference, type, movement_type, amount, currency, description, created_at')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
          .limit(100),
      ])

      const lList = loans || []
      const iList = invs || []
      const cList = cash || []

      setSummary({
        activeLoans: lList.filter((l) => l.status === 'active' || l.status === 'overdue').length,
        totalLoanBalance: lList.reduce((acc, l) => acc + (parseFloat(l.balance_total) || 0), 0),
        activeInvestments: iList.filter((i) => i.status === 'active').length,
        totalInvestmentPrincipal: iList.reduce((acc, i) => acc + (parseFloat(i.principal_amount) || 0), 0),
        cashMovements: cList.length,
      })

      if (tab === 'loans') {
        setRows(
          lList.map((l) => ({
            code: l.loan_code || l.id?.slice(0, 8),
            party: `${l.clients?.first_name || ''} ${l.clients?.last_name || ''}`.trim() || 'Cliente',
            amount: fmt(l.balance_total ?? l.principal_amount, l.currency || 'DOP'),
            status: l.status || 'active',
            rawAmount: l.balance_total ?? l.principal_amount ?? 0,
            currency: l.currency || 'DOP',
          }))
        )
      } else if (tab === 'investments') {
        setRows(
          iList.map((i) => ({
            code: i.investment_code || i.id?.slice(0, 8),
            party: `${i.clients?.first_name || ''} ${i.clients?.last_name || ''}`.trim() || 'Inversionista',
            amount: fmt(i.current_balance ?? i.principal_amount, i.currency || 'DOP'),
            status: i.status || 'active',
            rawAmount: i.current_balance ?? i.principal_amount ?? 0,
            currency: i.currency || 'DOP',
          }))
        )
      } else {
        setRows(
          cList.map((m) => ({
            code: m.reference || m.id?.slice(0, 8),
            party: m.description || ((m.type || m.movement_type) === 'out' ? 'Salida de caja' : 'Entrada de caja'),
            amount: fmt(m.amount, m.currency || 'DOP'),
            status: (m.type || m.movement_type) === 'out' ? 'out' : 'in',
            rawAmount: m.amount ?? 0,
            currency: m.currency || 'DOP',
          }))
        )
      }
    } catch (err) {
      console.error('Error cargando reportes:', err)
    }
    setLoading(false)
  }, [companyId, tab])

  useEffect(() => {
    loadReportData()
  }, [loadReportData])

  function exportCsv() {
    if (!rows.length) return
    const header = ['Codigo', 'Detalle', 'Monto', 'Moneda', 'Estado']
    const lines = rows.map((r) =>
      [r.code, r.party, r.rawAmount, r.currency, r.status]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    const blob = new Blob([[header.join(','), ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `reporte-${tab}-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Reportes y Analítica</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            Consolidado de préstamos, inversiones y flujo de caja con exportación CSV
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={buildReportsWhatsAppUrl(summary)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
          <button type="button" className="btn btn-primary" onClick={exportCsv} disabled={!rows.length}>
            <Download size={14} /> Exportar CSV
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <span className="text-xs text-hpa-slate-5 block">Cartera de Préstamos</span>
          <strong className="text-lg font-bold text-hpa-slate-9">
            {fmt(summary.totalLoanBalance, 'DOP')}
          </strong>
          <span className="text-[11px] text-hpa-slate-5 block mt-0.5">
            {summary.activeLoans} préstamos activos/mora
          </span>
        </div>
        <div className="card p-4">
          <span className="text-xs text-hpa-slate-5 block">Capital Invertido</span>
          <strong className="text-lg font-bold text-emerald-700">
            {fmt(summary.totalInvestmentPrincipal, 'DOP')}
          </strong>
          <span className="text-[11px] text-hpa-slate-5 block mt-0.5">
            {summary.activeInvestments} inversiones activas
          </span>
        </div>
        <div className="card p-4">
          <span className="text-xs text-hpa-slate-5 block">Movimientos de Caja</span>
          <strong className="text-lg font-bold text-hpa-slate-9">
            {summary.cashMovements}
          </strong>
          <span className="text-[11px] text-hpa-slate-5 block mt-0.5">
            Registros recientes en caja
          </span>
        </div>
      </div>

      <Tabs
        tabs={[
          { id: 'loans',       label: 'Préstamos' },
          { id: 'investments', label: 'Inversiones' },
          { id: 'cash',        label: 'Caja' },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="card p-0 overflow-hidden">
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Código / Ref</th>
                <th>Cliente / Detalle</th>
                <th>Monto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center">
                    <Spinner size={20} className="mx-auto" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    <Empty
                      icon={BarChart3}
                      title="Sin datos para este reporte"
                      desc="No hay registros disponibles en esta categoría."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={`${r.code}-${idx}`}>
                    <td className="font-mono text-xs font-semibold">{r.code}</td>
                    <td className="text-sm text-hpa-slate-9">{r.party}</td>
                    <td className="font-numeric font-semibold">{r.amount}</td>
                    <td className="text-xs uppercase font-semibold">{r.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
