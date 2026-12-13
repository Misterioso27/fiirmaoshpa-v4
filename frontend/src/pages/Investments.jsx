import { useState, useEffect, useCallback } from 'react'
import {
  Plus, TrendingUp, Building2, MessageCircle, DollarSign,
  Calendar, CheckCircle2, Clock, Edit2, ArrowUpRight
} from 'lucide-react'
import { db, supabase, fmt, fmtDate } from '@/lib/supabase'
import { StatusBadge, Modal, Field, Pagination, Empty, Spinner, Tabs } from '@/components/ui'
import BankTransferInfo from '@/components/BankTransferInfo'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const CURRENCIES = {
  DOP: { symbol: 'RD$', label: 'Peso Dominicano', flag: '🇩🇴' },
  BRL: { symbol: 'R$',  label: 'Real Brasileño',  flag: '🇧🇷' },
  USD: { symbol: '$',   label: 'Dólar Americano', flag: '🇺🇸' },
  EUR: { symbol: '€',   label: 'Euro',            flag: '🇪🇺' },
  GBP: { symbol: '£',   label: 'Libra Esterlina', flag: '🇬🇧' },
}

function fmtCurrency(amount, currency = 'DOP') {
  const c = CURRENCIES[currency] || CURRENCIES.DOP
  return `${c.symbol} ${parseFloat(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function buildInvestmentWhatsAppUrl(inv) {
  const code = inv?.investment_code || 'Inversión'
  const clientName = `${inv?.clients?.first_name || ''} ${inv?.clients?.last_name || ''}`.trim() || 'Inversionista'
  const cur = inv?.currency || 'DOP'
  const amount = inv?.current_balance ?? inv?.principal_amount ?? 0
  const msg = `Hola FIIRMAOSHPA, contacto sobre inversión ${code} (${clientName}) por ${fmtCurrency(amount, cur)}.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Investments() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const branchId  = user?.branch?.id  || 'b0000000-0000-4000-8000-000000000001'
  const isClient  = user?.role?.code === 'client'

  const [tab, setTab]                   = useState('investments')
  const [items, setItems]               = useState([])
  const [loading, setLoading]           = useState(true)
  const [page, setPage]                 = useState(1)
  const [pagination, setPagination]     = useState({})
  const [status, setStatus]             = useState('')
  const [showModal, setShowModal]       = useState(false)
  const [selected, setSelected]         = useState(null)
  const [clients, setClients]           = useState([])
  const [myClientId, setMyClientId]     = useState(null)
  const [resolvingClient, setResolvingClient] = useState(isClient)
  const [showBankInfo, setShowBankInfo] = useState(false)
  const [saving, setSaving]             = useState(false)

  const [form, setForm] = useState({
    client_id: '',
    currency: 'DOP',
    principal_amount: '',
    monthly_rate: '2.5',
    term_months: '6',
    payout_frequency: 'monthly',
    start_date: new Date().toISOString().split('T')[0],
    notes: '',
  })

  useEffect(() => {
    if (!isClient || !user?.id) {
      setResolvingClient(false)
      return
    }
    ;(async () => {
      try {
        const c = await db.getClientByUserId(user.id, user?.email)
        setMyClientId(c?.id || null)
      } catch (e) {
        console.error(e)
      }
      setResolvingClient(false)
    })()
  }, [isClient, user?.id, user?.email])

  const load = useCallback(async () => {
    if (!companyId) return
    if (isClient && resolvingClient) return
    if (isClient && !myClientId) {
      setItems([])
      setPagination({})
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      if (typeof db.getInvestments === 'function') {
        const data = await db.getInvestments({
          page,
          limit: 20,
          status,
          companyId,
          clientId: isClient ? myClientId : null,
        })
        setItems(data.investments || data.items || [])
        setPagination(data.pagination || {})
      } else {
        let q = supabase
          .from('investments')
          .select('*, clients(id, first_name, last_name, client_code)', { count: 'exact' })
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
        if (isClient && myClientId) q = q.eq('client_id', myClientId)
        if (status) q = q.eq('status', status)
        const from = (page - 1) * 20
        const { data, count, error } = await q.range(from, from + 19)
        if (error) throw error
        setItems(data || [])
        setPagination({
          total: count || 0,
          pages: Math.max(1, Math.ceil((count || 0) / 20)),
        })
      }
    } catch (e) {
      console.error('Error cargando inversiones:', e)
    }
    setLoading(false)
  }, [tab, page, status, companyId, isClient, myClientId, resolvingClient])

  useEffect(() => {
    load()
  }, [load])

  function fc(k, v) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function fetchClients() {
    try {
      const { data } = await supabase
        .from('clients')
        .select('id, first_name, last_name, client_code')
        .eq('company_id', companyId)
        .limit(100)
      if (data) setClients(data)
    } catch (e) {
      console.error(e)
    }
  }

  async function openNew() {
    setSelected(null)
    setForm({
      client_id: isClient ? myClientId || '' : '',
      currency: 'DOP',
      principal_amount: '',
      monthly_rate: '2.5',
      term_months: '6',
      payout_frequency: 'monthly',
      start_date: new Date().toISOString().split('T')[0],
      notes: '',
    })
    setShowModal(true)
    if (!isClient) await fetchClients()
  }

  async function openEdit(inv) {
    if (isClient) return
    const nextStatus = prompt(
      `Estado de la inversión ${inv.investment_code || inv.id}\n(pending / active / matured / withdrawn / cancelled)`,
      inv.status || 'active'
    )
    if (nextStatus && nextStatus !== inv.status) {
      try {
        const { error } = await supabase
          .from('investments')
          .update({ status: nextStatus, updated_at: new Date().toISOString() })
          .eq('id', inv.id)
        if (error) throw error
        load()
      } catch (err) {
        alert(err.message)
      }
    }
  }

  async function save() {
    setSaving(true)
    try {
      const clientIdToUse = isClient ? myClientId : form.client_id
      const principal = parseFloat(form.principal_amount)
      const rate = parseFloat(form.monthly_rate) || 0
      const months = parseInt(form.term_months, 10) || 6

      if (!clientIdToUse) throw new Error('Selecciona o vincula un cliente/inversionista.')
      if (!principal || principal <= 0) throw new Error('Ingresa un monto de inversión válido.')

      const monthlyReturn = Math.round(principal * (rate / 100) * 100) / 100
      const projectedTotalReturn = Math.round(monthlyReturn * months * 100) / 100
      const code = `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`

      if (typeof db.createInvestment === 'function') {
        await db.createInvestment(
          {
            client_id: clientIdToUse,
            investment_code: code,
            currency: form.currency || 'DOP',
            principal_amount: principal,
            current_balance: principal,
            monthly_rate: rate,
            term_months: months,
            payout_frequency: form.payout_frequency || 'monthly',
            projected_return: projectedTotalReturn,
            start_date: form.start_date,
            notes: form.notes || null,
            status: isClient ? 'pending' : 'active',
          },
          companyId,
          branchId,
          user?.id
        )
      } else {
        const { error } = await supabase.from('investments').insert({
          company_id: companyId,
          branch_id: branchId,
          client_id: clientIdToUse,
          investment_code: code,
          currency: form.currency || 'DOP',
          principal_amount: principal,
          current_balance: principal,
          monthly_rate: rate,
          term_months: months,
          payout_frequency: form.payout_frequency || 'monthly',
          projected_return: projectedTotalReturn,
          start_date: form.start_date,
          notes: form.notes || null,
          status: isClient ? 'pending' : 'active',
          created_by: user?.id || null,
        })
        if (error) throw error
      }

      setShowModal(false)
      load()
    } catch (err) {
      alert('❌ ' + err.message)
    }
    setSaving(false)
  }

  const principalNum = parseFloat(form.principal_amount) || 0
  const rateNum = parseFloat(form.monthly_rate) || 0
  const monthsNum = parseInt(form.term_months, 10) || 0
  const estMonthly = Math.round(principalNum * (rateNum / 100) * 100) / 100
  const estTotalYield = Math.round(estMonthly * monthsNum * 100) / 100

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">
            {isClient ? 'Mis Inversiones' : 'Inversiones'}
          </h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            {isClient
              ? 'Registra solicitudes de inversión, consulta rendimientos y coordina por WhatsApp'
              : 'Gestión de capital invertido, rendimientos y cuentas de inversionistas'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setShowBankInfo((v) => !v)}
          >
            <Building2 size={14} /> {showBankInfo ? 'Ocultar Datos Bancarios' : 'Ver Datos Bancarios'}
          </button>
          <a
            href={buildInvestmentWhatsAppUrl({})}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={15} /> {isClient ? 'Nueva Inversión' : 'Registrar Inversión'}
          </button>
        </div>
      </div>

      {showBankInfo && (
        <div className="card p-4">
          <BankTransferInfo companyId={companyId} />
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <Tabs
          tabs={[
            { id: 'investments', label: isClient ? 'Mis Inversiones' : 'Inversiones' },
          ]}
          active={tab}
          onChange={(t) => {
            setTab(t)
            setPage(1)
          }}
        />
        <select
          className="select w-44"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Todos los estados</option>
          <option value="pending">Pendiente</option>
          <option value="active">Activa</option>
          <option value="matured">Vencida / Cumplida</option>
          <option value="withdrawn">Retirada</option>
          <option value="cancelled">Cancelada</option>
        </select>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Código</th>
                {!isClient && <th>Inversionista</th>}
                <th>Capital</th>
                <th>Balance Actual</th>
                <th>Tasa / Plazo</th>
                <th>Estado</th>
                <th>Inicio</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <Spinner size={20} className="mx-auto" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <Empty
                      icon={TrendingUp}
                      title="Sin inversiones registradas"
                      desc={
                        isClient
                          ? 'Aún no tienes inversiones registradas. Usa "Nueva Inversión" para comenzar.'
                          : 'No hay inversiones que coincidan con el filtro.'
                      }
                    />
                  </td>
                </tr>
              ) : (
                items.map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-mono text-xs font-semibold">
                      {inv.investment_code || '—'}
                    </td>
                    {!isClient && (
                      <td>
                        <p className="font-medium text-hpa-slate-9">
                          {inv.clients?.first_name} {inv.clients?.last_name}
                        </p>
                        <p className="text-xs text-hpa-slate-5">{inv.clients?.client_code}</p>
                      </td>
                    )}
                    <td className="font-numeric">
                      {fmtCurrency(inv.principal_amount, inv.currency)}
                    </td>
                    <td className="font-numeric font-semibold">
                      {fmtCurrency(inv.current_balance ?? inv.principal_amount, inv.currency)}
                    </td>
                    <td className="text-xs">
                      {inv.monthly_rate ?? 0}% / {inv.term_months ?? 0} m
                    </td>
                    <td>
                      <StatusBadge status={inv.status || 'active'} />
                    </td>
                    <td className="text-xs text-hpa-slate-5">
                      {fmtDate(inv.start_date || inv.created_at)}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={buildInvestmentWhatsAppUrl(inv)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm btn-icon text-emerald-600"
                          title="Contactar por WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                        {!isClient && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-icon"
                            onClick={() => openEdit(inv)}
                            title="Cambiar estado"
                          >
                            <Edit2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          pages={pagination.pages}
          total={pagination.total}
          limit={20}
          onChange={setPage}
        />
      </div>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={isClient ? 'Nueva Solicitud de Inversión' : 'Registrar Inversión'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner size={14} /> : 'Guardar Inversión'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {!isClient && (
            <Field label="Inversionista / Cliente" required>
              <select
                className="select"
                value={form.client_id}
                onChange={(e) => fc('client_id', e.target.value)}
              >
                <option value="">Seleccionar...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.first_name} {c.last_name} ({c.client_code})
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="form-row">
            <Field label="Moneda">
              <select
                className="select"
                value={form.currency}
                onChange={(e) => fc('currency', e.target.value)}
              >
                {Object.entries(CURRENCIES).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {meta.flag} {code} — {meta.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Capital a Invertir" required>
              <input
                type="number"
                className="input"
                value={form.principal_amount}
                onChange={(e) => fc('principal_amount', e.target.value)}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Tasa Mensual Estimada (%)">
              <input
                type="number"
                step="0.1"
                className="input"
                value={form.monthly_rate}
                onChange={(e) => fc('monthly_rate', e.target.value)}
              />
            </Field>
            <Field label="Plazo (Meses)">
              <input
                type="number"
                className="input"
                value={form.term_months}
                onChange={(e) => fc('term_months', e.target.value)}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Frecuencia de Rendimiento">
              <select
                className="select"
                value={form.payout_frequency}
                onChange={(e) => fc('payout_frequency', e.target.value)}
              >
                <option value="monthly">Mensual</option>
                <option value="quarterly">Trimestral</option>
                <option value="at_maturity">Al vencimiento</option>
              </select>
            </Field>
            <Field label="Fecha de Inicio">
              <input
                type="date"
                className="input"
                value={form.start_date}
                onChange={(e) => fc('start_date', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Notas / Observaciones">
            <input
              type="text"
              className="input"
              value={form.notes}
              onChange={(e) => fc('notes', e.target.value)}
            />
          </Field>

          {principalNum > 0 && (
            <div className="p-3.5 rounded-xl bg-hpa-slate-1 border border-hpa-slate-2 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-hpa-slate-5 block">Rendimiento mensual estimado</span>
                <strong className="text-hpa-slate-9">{fmtCurrency(estMonthly, form.currency)}</strong>
              </div>
              <div>
                <span className="text-hpa-slate-5 block">Rendimiento total ({monthsNum}m)</span>
                <strong className="text-emerald-700">{fmtCurrency(estTotalYield, form.currency)}</strong>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}
