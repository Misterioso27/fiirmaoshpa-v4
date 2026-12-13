import { useState } from 'react'
import { Sparkles, Send, MessageCircle, Bot, User, Copy, Check } from 'lucide-react'
import { supabase, fmt } from '@/lib/supabase'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const QUICK_PROMPTS = [
  'Resumen rápido de préstamos y cartera activa',
  'Checklist para aprobar o desembolsar un préstamo',
  'Cómo registrar una inversión y calcular rendimiento mensual',
  'Mensaje profesional de cobranza por WhatsApp',
]

function buildAiWhatsAppUrl(text) {
  const clean = (text || 'Hola FIIRMAOSHPA, deseo apoyo del equipo operativo.').slice(0, 900)
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(clean)}`
}

export default function AI() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [copiedIdx, setCopiedIdx] = useState(null)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hola. Soy el asistente operativo de FIIRMAOSHPA. Puedo ayudarte a consultar métricas rápidas de tu base en Supabase, redactar mensajes de cobranza/aprobación o preparar resúmenes para enviar por WhatsApp.',
    },
  ])

  async function buildSmartReply(promptText) {
    const q = promptText.toLowerCase()

    if (q.includes('préstamo') || q.includes('prestamo') || q.includes('cartera') || q.includes('resumen')) {
      const [{ data: loans }, { data: apps }] = await Promise.all([
        supabase
          .from('loans')
          .select('id, balance_total, principal_amount, currency, status')
          .eq('company_id', companyId)
          .limit(200),
        supabase
          .from('loan_applications')
          .select('id, status')
          .eq('company_id', companyId)
          .limit(200),
      ])

      const lList = loans || []
      const aList = apps || []
      const totalBalance = lList.reduce(
        (acc, l) => acc + (parseFloat(l.balance_total ?? l.principal_amount) || 0),
        0
      )
      const pendingApps = aList.filter((a) => ['submitted', 'in_review'].includes(a.status)).length
      const approvedApps = aList.filter((a) => a.status === 'approved').length

      return [
        `Resumen operativo FIIRMAOSHPA:`,
        `• Préstamos registrados: ${lList.length} | Saldo acumulado: ${fmt(totalBalance, 'DOP')}`,
        `• Solicitudes en revisión/enviadas: ${pendingApps} | Aprobadas listas para desembolso: ${approvedApps}`,
        `• Puedes revisar el detalle y generar/confirmar pagarés en el módulo de Préstamos.`,
      ].join('\n')
    }

    if (q.includes('cobranza') || q.includes('whatsapp') || q.includes('mora')) {
      return [
        `Plantilla sugerida para cobranza por WhatsApp:`,
        `"Hola, le saludamos de FIIRMAOSHPA. Le recordamos amablemente el seguimiento de su cuota/saldo pendiente. Si ya realizó el pago o desea coordinar una fecha exacta, por favor compártanos su comprobante por este medio para actualizar su cuenta."`,
      ].join('\n')
    }

    if (q.includes('inversión') || q.includes('inversion') || q.includes('rendimiento')) {
      return [
        `Cálculo de inversión:`,
        `• Rendimiento mensual estimado = Capital × (Tasa Mensual / 100)`,
        `• Rendimiento total del plazo = Rendimiento Mensual × Plazo en Meses`,
        `• Puedes registrar nuevas inversiones y ver los datos bancarios desde el módulo de Inversiones.`,
      ].join('\n')
    }

    return [
      `Consulta registrada: "${promptText}"`,
      `• Verifica los registros en tiempo real en Préstamos, Inversiones, Cobranzas o Caja, o envía este resumen directamente a WhatsApp para coordinación del equipo.`,
    ].join('\n')
  }

  async function handleSend(customText) {
    const text = (customText ?? input).trim()
    if (!text || sending) return

    const nextMessages = [...messages, { role: 'user', content: text }]
    setMessages(nextMessages)
    if (!customText) setInput('')
    setSending(true)

    try {
      const reply = await buildSmartReply(text)
      setMessages([...nextMessages, { role: 'assistant', content: reply }])
    } catch (err) {
      setMessages([
        ...nextMessages,
        {
          role: 'assistant',
          content: `No pude consultar todos los datos en este momento (${err.message}). Intenta nuevamente o contacta por WhatsApp.`,
        },
      ])
    }

    setSending(false)
  }

  function copyMessage(text, idx) {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {})
    }
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 1800)
  }

  const lastAssistantText =
    [...messages].reverse().find((m) => m.role === 'assistant')?.content || ''

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Asistente IA Operativo</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            Consultas rápidas de cartera, plantillas de gestión y envío directo por WhatsApp
          </p>
        </div>
        <a
          href={buildAiWhatsAppUrl(lastAssistantText)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary"
        >
          <MessageCircle size={14} /> Enviar Resumen por WhatsApp
        </a>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => handleSend(qp)}
            disabled={sending}
            className="btn btn-ghost btn-sm border border-hpa-slate-2"
          >
            <Sparkles size={12} /> {qp}
          </button>
        ))}
      </div>

      <div className="card p-4 space-y-4">
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {messages.map((m, idx) => {
            const isUser = m.role === 'user'
            return (
              <div
                key={idx}
                className={`p-3.5 rounded-xl border text-xs whitespace-pre-line ${
                  isUser
                    ? 'bg-blue-50/70 border-blue-200 ml-auto max-w-xl text-hpa-slate-9'
                    : 'bg-hpa-slate-1 border-hpa-slate-2 mr-auto max-w-2xl text-hpa-slate-8'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 font-bold text-hpa-slate-9">
                    {isUser ? <User size={13} /> : <Bot size={13} />}
                    {isUser ? user?.full_name || 'Tú' : 'Asistente FIIRMAOSHPA'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyMessage(m.content, idx)}
                      className="p-1 rounded hover:bg-black/5 text-hpa-slate-5"
                      title="Copiar"
                    >
                      {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                    <a
                      href={buildAiWhatsAppUrl(m.content)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 rounded hover:bg-black/5 text-emerald-700"
                      title="Enviar por WhatsApp"
                    >
                      <MessageCircle size={12} />
                    </a>
                  </div>
                </div>
                <div>{m.content}</div>
              </div>
            )
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSend()
          }}
          className="flex items-center gap-2 pt-2 border-t border-hpa-slate-2"
        >
          <input
            type="text"
            className="input flex-1"
            placeholder="Escribe una consulta operativa, de cartera, inversiones o cobranza..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
            <Send size={14} /> {sending ? 'Consultando...' : 'Enviar'}
          </button>
        </form>
      </div>
    </div>
  )
}
