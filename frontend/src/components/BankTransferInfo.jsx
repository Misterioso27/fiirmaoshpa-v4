import { useState, useEffect, useCallback } from 'react'
import { Building2, Copy, Check, MessageCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildReceiptWhatsAppUrl(account, user) {
  const bankLabel = account?.label || account?.bank_name || 'Cuenta Bancaria'
  const accNum = account?.account_number || ''
  const cur = account?.currency || 'DOP'
  const sender = user?.full_name || user?.email || 'Cliente'
  const msg = `Hola FIIRMAOSHPA, soy ${sender}. Realicé/deseo confirmar una transferencia a ${bankLabel}${accNum ? ` (${accNum})` : ''} en ${cur} y adjuntaré mi comprobante.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function BankTransferInfo({ companyId: propCompanyId }) {
  const { user } = useAuthStore()
  const companyId = propCompanyId || user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState(null)

  const loadAccounts = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('is_primary', { ascending: false })

      if (error) throw error
      setAccounts(data || [])
    } catch (err) {
      console.error('Error cargando cuentas bancarias:', err)
    }
    setLoading(false)
  }, [companyId])

  useEffect(() => {
    loadAccounts()
  }, [loadAccounts])

  function copyText(text, id) {
    if (!text) return
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {})
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1800)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Building2 size={16} className="text-blue-900" />
          <h3 className="text-sm font-bold text-hpa-slate-9">
            Datos Bancarios para Transferencias y Comprobantes
          </h3>
        </div>
        <a
          href={buildReceiptWhatsAppUrl(accounts[0], user)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-ghost btn-sm text-emerald-700"
        >
          <MessageCircle size={13} /> Enviar Comprobante por WhatsApp
        </a>
      </div>

      {loading ? (
        <div className="py-6 text-center">
          <Spinner size={18} className="mx-auto" />
        </div>
      ) : accounts.length === 0 ? (
        <div className="p-4 rounded-lg bg-hpa-slate-1 border border-hpa-slate-2 flex items-center justify-between gap-3 flex-wrap text-xs">
          <span className="text-hpa-slate-6">
            No hay cuentas bancarias activas registradas aún. Solicita los datos vigentes por WhatsApp.
          </span>
          <a
            href={buildReceiptWhatsAppUrl(null, user)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary btn-sm"
          >
            <MessageCircle size={13} /> Consultar por WhatsApp
          </a>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {accounts.map((acc) => {
            const copyValue = acc.account_number || acc.pix_key || acc.iban || ''
            return (
              <div
                key={acc.id}
                className="p-3.5 rounded-xl border border-hpa-slate-2 bg-hpa-slate-1 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-hpa-slate-9">
                    {acc.label || acc.bank_name || 'Cuenta'}
                  </span>
                  <span className="badge badge-gray">{acc.currency || 'DOP'}</span>
                </div>
                {acc.bank_name && (
                  <p className="text-hpa-slate-6">
                    Banco: <strong className="text-hpa-slate-9">{acc.bank_name}</strong>
                  </p>
                )}
                {acc.account_number && (
                  <p className="text-hpa-slate-6 font-mono">
                    Cuenta: <strong className="text-hpa-slate-9">{acc.account_number}</strong>
                  </p>
                )}
                {acc.pix_key && (
                  <p className="text-hpa-slate-6 font-mono">
                    PIX / Clave: <strong className="text-hpa-slate-9">{acc.pix_key}</strong>
                  </p>
                )}
                {acc.holder_name && (
                  <p className="text-hpa-slate-6">
                    Titular: <span className="text-hpa-slate-9">{acc.holder_name}</span>
                  </p>
                )}

                <div className="pt-2 flex items-center justify-between gap-2">
                  {copyValue ? (
                    <button
                      type="button"
                      onClick={() => copyText(copyValue, acc.id)}
                      className="btn btn-ghost btn-sm"
                    >
                      {copiedId === acc.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === acc.id ? 'Copiado' : 'Copiar dato'}
                    </button>
                  ) : (
                    <span />
                  )}
                  <a
                    href={buildReceiptWhatsAppUrl(acc, user)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm text-emerald-700"
                  >
                    <MessageCircle size={12} /> Confirmar pago
                  </a>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
