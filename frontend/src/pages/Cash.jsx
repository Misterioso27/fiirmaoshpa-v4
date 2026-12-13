import { useState, useEffect, useCallback } from 'react'
import {
  Wallet, Plus, ArrowDownLeft, ArrowUpRight,
  MessageCircle, DollarSign, Building2, CheckCircle2
} from 'lucide-react'
import { db, supabase, fmt, fmtDate } from '@/lib/supabase'
import { StatusBadge, Modal, Field, Pagination, Empty, Spinner, Tabs } from '@/components/ui'
import BankTransferInfo from '@/components/BankTransferInfo'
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

function buildCashWhatsAppUrl(mov) {
  const ref = mov?.reference || mov?.id?.slice(0, 8) || 'Caja'
  const cur = mov?.currency || 'DOP'
  const amt = mov?.amount ?? 0
  const kind = mov?.type === 'out' || mov?.movement_type === 'out' ? 'Salida' : 'Entrada'
  const msg = `Hola FIIRMAOSHPA, reporte/consulta de caja (${kind} · Ref: ${ref}) por ${fmtCurrency(amt, cur)}.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Cash() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const branchId  = user?.branch?.id  || 'b0000000-0000-4000-8000-000000000001'
  const isClient  = user?.role?.code === 'client'

  const [tab, setTab]               = useState('movements')
  const [items, setItems]           = useState([])
  const [loading, setLoading]       = useState(true)
  const [page, setPage]             = useState(1)
  const [pagination, setPagination] = useState({})
  const [showModal, setShowModal]   = useState(false)
  const [showBankInfo, setShowBankInfo] = useState(false)
  const [saving, setSaving]         = useState(false)

  const [form, setForm] = useState({
    type: 'in',
    currency: 'DOP',
    amount: '',
    method: 'cash',
    reference: '',
    description: '',
    movement_date: new Date().toISOString().split('T')[0],
  })

  const load = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      if (typeof db.getCashMovements === 'function') {
        const data = await db.getCashMovements({
          page,
          limit: 20,
          companyId,
          branchId: isClient ? null : branchId,
        })
        setItems(data.movements || data.items || [])
        setPagination(data.pagination || {})
      } else {
        let q = supabase
          .from('cash_movements')
          .select('*', { count: 'exact' })
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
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
      console.error('Error cargando movimientos de caja:', e)
    }
    setLoading(false)
  }, [companyId, branchId, isClient, page])

  useEffect(() => {
    load()
  }, [load])

  function fc(k, v) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  function openNew() {
    setForm({
      type: 'in',
      currency: 'DOP',
      amount: '',
      method: 'cash',
      reference: '',
      description: '',
      movement_date: new Date().toISOString().split('T')[0],
    })
    setShowModal(true)
  }

  async function save() {
    setSaving(true)
    try {
      const amountNum = parseFloat(form.amount)
      if (!amountNum || amountNum <= 0) {
        throw new Error('Ingresa un monto válido mayor a cero.')
      }

      const payload = {
        company_id: companyId,
        branch_id: branchId,
        type: form.type || 'in',
        movement_type: form.type || 'in',
        currency: form.currency || 'DOP',
        amount: amountNum,
        method: form.method || 'cash',
        reference: form.reference || null,
        description: form.description || null,
        movement_date: form.movement_date || new Date().toISOString().split('T')[0],
        created_by: user?.id || null,
      }

      if (typeof db.createCashMovement === 'function') {
        await db.createCashMovement(payload)
      } else {
        const { error } = await supabase.from('cash_movements').insert(payload)
        if (error) throw error
      }

      setShowModal(false)
      load()
    } catch (err) {
      alert('❌ ' + err.message)
    }
    setSaving(false)
  }

  const totalIn = items
    .filter((m) => (m.type || m.movement_type) !== 'out')
    .reduce((acc, m) => acc + (parseFloat(m.amount) || 0), 0)

  const totalOut = items
    .filter((m) => (m.type || m.movement_type) === 'out')
    .reduce((acc, m) => acc + (parseFloat(m.amount) || 0), 0)

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Caja y Movimientos</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            Control de entradas, salidas de efectivo/transferencia y soporte operativo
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
            href={buildCashWhatsAppUrl({})}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp Caja
          </a>
          {!isClient && (
            <button className="btn btn-primary" onClick={openNew}>
              <Plus size={15} /> Nuevo Movimiento
            </button>
          )}
        </div>
      </div>

      {showBankInfo && (
        <div className="card p-4">
          <BankTransferInfo companyId={companyId} />
        </div>
      )}

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <span className="text-xs text-hpa-slate-5 block">Entradas (vista actual)</span>
          <strong className="text-lg font-bold text-emerald-700">
            {fmtCurrency(totalIn, form.currency)}
          </strong>
        </div>
        <div className="card p-4">
          <span className="text-xs text-hpa-slate-5 block">Salidas (vista actual)</span>
          <strong className="text-lg font-bold text-red-700">
            {fmtCurrency(totalOut, form.currency)}
          </strong>
        </div>
        <div className="card p-4">
          <span className="text-xs text-hpa-slate-5 block">Neto (vista actual)</span>
          <strong className="text-lg font-bold text-hpa-slate-9">
            {fmtCurrency(totalIn - totalOut, form.currency)}
          </strong>
        </div>
      </div>

      <Tabs
        tabs={[{ id: 'movements', label: 'Movimientos de Caja' }]}
        active={tab}
        onChange={setTab}
      />

      <div className="card p-0 overflow-hidden">
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Descripción / Referencia</th>
                <th>Método</th>
                <th>Monto</th>
                <th>Fecha</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <Spinner size={20} className="mx-auto" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <Empty
                      icon={Wallet}
                      title="Sin movimientos registrados"
                      desc="Aún no hay movimientos de caja en este período."
                    />
                  </td>
                </tr>
              ) : (
                items.map((mov) => {
                  const isOut = (mov.type || mov.movement_type) === 'out'
                  return (
                    <tr key={mov.id}>
                      <td>
                        <span
                          className={`badge inline-flex items-center gap-1 ${
                            isOut ? 'badge-red' : 'badge-green'
                          }`}
                        >
                          {isOut ? <ArrowUpRight size={12} /> : <ArrowDownLeft size={12} />}
                          {isOut ? 'Salida' : 'Entrada'}
                        </span>
                      </td>
                      <td>
                        <p className="font-medium text-hpa-slate-9">
                          {mov.description || mov.notes || 'Movimiento de caja'}
                        </p>
                        <p className="text-xs text-hpa-slate-5">
                          Ref: {mov.reference || mov.id?.slice(0, 8)}
                        </p>
                      </td>
                      <td className="capitalize text-xs">{mov.method || 'cash'}</td>
                      <td
                        className={`font-numeric font-semibold ${
                          isOut ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? '-' : '+'}
                        {fmtCurrency(mov.amount, mov.currency)}
                      </td>
                      <td className="text-xs text-hpa-slate-5">
                        {fmtDate(mov.movement_date || mov.created_at)}
                      </td>
                      <td className="text-right">
                        <a
                          href={buildCashWhatsAppUrl(mov)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm btn-icon text-emerald-600"
                          title="Enviar por WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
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
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Registrar Movimiento de Caja"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner size={14} /> : 'Guardar Movimiento'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="form-row">
            <Field label="Tipo de Movimiento" required>
              <select
                className="select"
                value={form.type}
                onChange={(e) => fc('type', e.target.value)}
              >
                <option value="in">Entrada (+)</option>
                <option value="out">Salida (-)</option>
              </select>
            </Field>
            <Field label="Moneda">
              <select
                className="select"
                value={form.currency}
                onChange={(e) => fc('currency', e.target.value)}
              >
                {Object.entries(CURRENCIES).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {code} — {meta.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="form-row">
            <Field label="Monto" required>
              <input
                type="number"
                step="0.01"
                className="input"
                value={form.amount}
                onChange={(e) => fc('amount', e.target.value)}
              />
            </Field>
            <Field label="Método">
              <select
                className="select"
                value={form.method}
                onChange={(e) => fc('method', e.target.value)}
              >
                <option value="cash">Efectivo</option>
                <option value="transfer">Transferencia</option>
                <option value="check">Cheque</option>
              </select>
            </Field>
          </div>

          <div className="form-row">
            <Field label="Fecha">
              <input
                type="date"
                className="input"
                value={form.movement_date}
                onChange={(e) => fc('movement_date', e.target.value)}
              />
            </Field>
            <Field label="Referencia / Comprobante">
              <input
                type="text"
                className="input"
                value={form.reference}
                onChange={(e) => fc('reference', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Descripción / Motivo">
            <input
              type="text"
              className="input"
              value={form.description}
              onChange={(e) => fc('description', e.target.value)}
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
