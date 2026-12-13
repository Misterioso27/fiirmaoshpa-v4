import { useState, useEffect, useCallback } from 'react'
import {
  PhoneCall, CheckCircle2, AlertTriangle, Search,
  MessageCircle, Calendar, DollarSign, Plus, Edit2
} from 'lucide-react'
import { db, supabase, fmt, fmtDate } from '@/lib/supabase'
import { StatusBadge, Modal, Field, Pagination, Empty, Spinner, Tabs } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const CURRENCIES = {
  DOP: { symbol: 'RD$', label: 'Peso Dominicano' },
  BRL: { symbol: 'R$',  label: 'Real Brasileño' },
  USD: { symbol: '$',   label: 'Dólar Americano' },
  EUR: { symbol: '€',   label: 'Euro' },
  GBP: { symbol: '£',   label: 'Libra Esterlina' },
}

function fmtCurrency(amount, currency = 'DOP') {
  const c = CURRENCIES[currency] || CURRENCIES.DOP
  return `${c.symbol} ${parseFloat(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function buildCollectionWhatsAppUrl(item) {
  const code = item?.loan_code || item?.installment_code || item?.id || 'Cuenta'
  const clientName =
    `${item?.clients?.first_name || ''} ${item?.clients?.last_name || ''}`.trim() ||
    item?.client_name ||
    'Cliente'
  const cur = item?.currency || 'DOP'
  const amount = item?.amount_due ?? item?.balance_due ?? item?.balance_total ?? 0
  const msg = `Hola FIIRMAOSHPA, seguimiento de cobranza para ${clientName} (Ref: ${code}) por ${fmtCurrency(amount, cur)}.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Collections() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const branchId  = user?.branch?.id  || 'b0000000-0000-4000-8000-000000000001'
  const isClient  = user?.role?.code === 'client'

  const [tab, setTab]               = useState('overdue')
  const [items, setItems]           = useState([])
  const [loading, setLoading]       = useState(true)
  const [search, setSearch]         = useState('')
  const [page, setPage]             = useState(1)
  const [pagination, setPagination] = useState({})
  const [myClientId, setMyClientId] = useState(null)
  const [resolvingClient, setResolvingClient] = useState(isClient)

  const [showLogModal, setShowLogModal] = useState(false)
  const [selectedItem, setSelectedItem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [logForm, setLogForm] = useState({
    action_type: 'whatsapp',
    promise_date: '',
    promise_amount: '',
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
      if (typeof db.getCollections === 'function') {
        const data = await db.getCollections({
          tab,
          page,
          limit: 20,
          search,
          companyId,
          clientId: isClient ? myClientId : null,
        })
        setItems(data.items || data.collections || [])
        setPagination(data.pagination || {})
      } else {
        let q = supabase
          .from('loans')
          .select('*, clients(id, first_name, last_name, client_code, phone_primary)', { count: 'exact' })
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })

        if (isClient && myClientId) q = q.eq('client_id', myClientId)
        if (tab === 'overdue') q = q.in('status', ['overdue', 'active'])
        if (tab === 'promises') q = q.eq('status', 'defaulted')

        const from = (page - 1) * 20
        const { data, count, error } = await q.range(from, from + 19)
        if (error) throw error

        const filtered = (data || []).filter((row) => {
          if (!search.trim()) return true
          const s = search.toLowerCase()
          const full = `${row.clients?.first_name || ''} ${row.clients?.last_name || ''} ${row.loan_code || ''} ${row.clients?.client_code || ''}`.toLowerCase()
          return full.includes(s)
        })

        setItems(filtered)
        setPagination({
          total: search.trim() ? filtered.length : (count || 0),
          pages: Math.max(1, Math.ceil((search.trim() ? filtered.length : (count || 0)) / 20)),
        })
      }
    } catch (e) {
      console.error('Error cargando cobranzas:', e)
    }
    setLoading(false)
  }, [tab, page, search, companyId, isClient, myClientId, resolvingClient])

  useEffect(() => {
    load()
  }, [load])

  function openLogModal(item) {
    setSelectedItem(item)
    setLogForm({
      action_type: 'whatsapp',
      promise_date: '',
      promise_amount: item.balance_total ?? item.amount_due ?? '',
      notes: '',
    })
    setShowLogModal(true)
  }

  async function saveLog() {
    if (!selectedItem) return
    setSaving(true)
    try {
      const payload = {
        company_id: companyId,
        branch_id: branchId,
        loan_id: selectedItem.id,
        client_id: selectedItem.client_id || null,
        channel: logForm.action_type,
        promise_date: logForm.promise_date || null,
        promise_amount: logForm.promise_amount ? parseFloat(logForm.promise_amount) : null,
        notes: logForm.notes || null,
        created_by: user?.id || null,
      }

      if (typeof db.createCollectionLog === 'function') {
        await db.createCollectionLog(payload)
      } else {
        const { error } = await supabase.from('collection_logs').insert(payload)
        if (error) throw error
      }

      setShowLogModal(false)
      setSelectedItem(null)
      load()
    } catch (err) {
      alert('❌ Error al guardar gestión de cobro: ' + err.message)
    }
    setSaving(false)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">
            {isClient ? 'Mis Cobranzas y Cuotas' : 'Cobranzas'}
          </h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            {isClient
              ? 'Consulta tus saldos pendientes, fechas de pago y coordina por WhatsApp'
              : 'Seguimiento de cuentas por cobrar, mora y acuerdos de pago'}
          </p>
        </div>
        <a
          href={buildCollectionWhatsAppUrl({})}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary"
        >
          <MessageCircle size={15} /> WhatsApp Cobranzas
        </a>
      </div>

      <div className="card p-4 flex items-center justify-between gap-3 flex-wrap">
        <Tabs
          tabs={[
            { id: 'overdue',  label: isClient ? 'Pendientes / Activas' : 'Cartera / Mora' },
            { id: 'promises', label: isClient ? 'Seguimiento'         : 'Casos Especiales' },
          ]}
          active={tab}
          onChange={(t) => {
            setTab(t)
            setPage(1)
          }}
        />
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-hpa-slate-4" />
          <input
            className="input pl-8"
            placeholder="Buscar por cliente, código o préstamo..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Referencia</th>
                {!isClient && <th>Cliente</th>}
                <th>Monto / Saldo</th>
                <th>Cuota</th>
                <th>Estado</th>
                <th>Fecha</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <Spinner size={20} className="mx-auto" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <Empty
                      icon={CheckCircle2}
                      title="Sin cuentas pendientes en esta vista"
                      desc="No hay registros de cobranza que coincidan con los filtros actuales."
                    />
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const amount = item.balance_total ?? item.amount_due ?? item.principal_amount ?? 0
                  return (
                    <tr key={item.id}>
                      <td className="font-mono text-xs font-semibold">
                        {item.loan_code || item.installment_code || item.id?.slice(0, 8)}
                      </td>
                      {!isClient && (
                        <td>
                          <p className="font-medium text-hpa-slate-9">
                            {item.clients?.first_name} {item.clients?.last_name}
                          </p>
                          <p className="text-xs text-hpa-slate-5">
                            {item.clients?.phone_primary || item.clients?.client_code || '—'}
                          </p>
                        </td>
                      )}
                      <td className="font-numeric font-semibold">
                        {fmtCurrency(amount, item.currency)}
                      </td>
                      <td className="font-numeric">
                        {item.installment_amount != null
                          ? fmtCurrency(item.installment_amount, item.currency)
                          : '—'}
                      </td>
                      <td>
                        <StatusBadge status={item.status || 'active'} />
                      </td>
                      <td className="text-xs text-hpa-slate-5">
                        {fmtDate(item.due_date || item.disbursed_at || item.created_at)}
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={buildCollectionWhatsAppUrl(item)}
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
                              className="btn btn-ghost btn-sm"
                              onClick={() => openLogModal(item)}
                              title="Registrar gestión o promesa de pago"
                            >
                              <PhoneCall size={12} /> Gestionar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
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
        open={showLogModal}
        onClose={() => setShowLogModal(false)}
        title={`Gestión de Cobranza — ${selectedItem?.loan_code || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowLogModal(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={saveLog} disabled={saving}>
              {saving ? <Spinner size={14} /> : 'Guardar Gestión'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Canal de Contacto">
            <select
              className="select"
              value={logForm.action_type}
              onChange={(e) => setLogForm((f) => ({ ...f, action_type: e.target.value }))}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="phone">Llamada telefónica</option>
              <option value="visit">Visita presencial</option>
              <option value="email">Correo electrónico</option>
            </select>
          </Field>

          <div className="form-row">
            <Field label="Fecha Promesa de Pago">
              <input
                type="date"
                className="input"
                value={logForm.promise_date}
                onChange={(e) => setLogForm((f) => ({ ...f, promise_date: e.target.value }))}
              />
            </Field>
            <Field label="Monto Prometido">
              <input
                type="number"
                step="0.01"
                className="input"
                value={logForm.promise_amount}
                onChange={(e) => setLogForm((f) => ({ ...f, promise_amount: e.target.value }))}
              />
            </Field>
          </div>

          <Field label="Observaciones / Acuerdo">
            <textarea
              className="input"
              rows={3}
              value={logForm.notes}
              onChange={(e) => setLogForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
