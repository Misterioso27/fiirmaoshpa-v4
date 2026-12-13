import { useState, useEffect, useCallback } from 'react'
import { RefreshCw, MessageCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const DEFAULT_RATES = [
  { code: 'USD', flag: '🇺🇸', rate: 60.5 },
  { code: 'BRL', flag: '🇧🇷', rate: 11.2 },
  { code: 'EUR', flag: '🇪🇺', rate: 65.8 },
  { code: 'GBP', flag: '🇬🇧', rate: 77.4 },
]

function buildRatesWhatsAppUrl(rates) {
  const summary = rates
    .map((r) => `${r.code}: ${Number(r.rate || 0).toFixed(2)}`)
    .join(' | ')
  const msg = `Hola FIIRMAOSHPA, deseo consultar tasas/operación de cambio (${summary}).`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function CurrencyTicker() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  const [rates, setRates] = useState(DEFAULT_RATES)
  const [loading, setLoading] = useState(false)

  const loadRates = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('system_config')
        .select('key, value')
        .eq('company_id', companyId)
        .in('key', ['fx_rate_usd', 'fx_rate_brl', 'fx_rate_eur', 'fx_rate_gbp'])

      if (!error && data?.length) {
        const map = {}
        data.forEach((row) => {
          const parsed = parseFloat(row.value)
          if (!Number.isNaN(parsed) && parsed > 0) {
            map[row.key] = parsed
          }
        })

        setRates((prev) =>
          prev.map((item) => {
            const key = `fx_rate_${item.code.toLowerCase()}`
            return map[key] ? { ...item, rate: map[key] } : item
          })
        )
      }
    } catch (err) {
      console.error('Error cargando tasas de cambio:', err)
    }
    setLoading(false)
  }, [companyId])

  useEffect(() => {
    loadRates()
  }, [loadRates])

  return (
    <div className="flex items-center gap-3 overflow-x-auto text-xs">
      <div className="flex items-center gap-2.5 flex-nowrap">
        {rates.map((item) => (
          <span
            key={item.code}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono"
            style={{
              background: 'rgba(255,255,255,0.05)',
              color: 'rgba(255,255,255,0.85)',
            }}
          >
            <span>{item.flag}</span>
            <strong>{item.code}</strong>
            <span style={{ color: 'var(--gold-primary)' }}>
              {Number(item.rate || 0).toFixed(2)}
            </span>
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={loadRates}
        className="p-1 rounded hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
        style={{ color: 'rgba(255,255,255,0.55)' }}
        title="Actualizar tasas"
        aria-label="Actualizar tasas"
      >
        <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
      </button>

      <a
        href={buildRatesWhatsAppUrl(rates)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold flex-shrink-0"
        style={{ background: 'rgba(34,197,94,0.16)', color: '#4ADE80' }}
        title="Consultar por WhatsApp"
      >
        <MessageCircle size={11} /> WA
      </a>
    </div>
  )
}
