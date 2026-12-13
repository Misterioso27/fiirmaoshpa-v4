import { useState, useEffect, useCallback } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, MessageCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const WHATSAPP_NUMBER = '5511945499699'

function buildBannerWhatsAppUrl(banner) {
  const brand = banner?.company_name || banner?.advertiser_name || 'Publicidad FIIRMAOSHPA'
  const msg = `Hola FIIRMAOSHPA, vi el anuncio de "${brand}" en la plataforma y deseo más información.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function BannerCarousel({ position = 'footer' }) {
  const [banners, setBanners] = useState([])
  const [index, setIndex] = useState(0)
  const [brokenIds, setBrokenIds] = useState({})

  const loadActiveBanners = useCallback(async () => {
    try {
      const today = new Date().toISOString().split('T')[0]
      const { data, error } = await supabase
        .from('ad_banners')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false })

      if (error) throw error

      const valid = (data || []).filter((b) => {
        if (b.start_date && b.start_date > today) return false
        if (b.end_date && b.end_date < today) return false
        return true
      })

      setBanners(valid)
      setIndex(0)
      setBrokenIds({})
    } catch (err) {
      console.error('Error cargando banners:', err)
    }
  }, [])

  useEffect(() => {
    loadActiveBanners()

    const channel = supabase
      .channel(`hpa-banners-${position}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ad_banners' }, () => {
        loadActiveBanners()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadActiveBanners, position])

  useEffect(() => {
    if (banners.length <= 1) return
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % banners.length)
    }, 6000)
    return () => clearInterval(timer)
  }, [banners.length])

  if (!banners.length) return null

  const current = banners[index % banners.length]
  const hasImage =
    typeof current.image_url === 'string' &&
    (current.image_url.startsWith('http://') || current.image_url.startsWith('https://')) &&
    !current.image_url.includes('share.google') &&
    !brokenIds[current.id]

  const targetHref =
    current.link_url &&
    (current.link_url.startsWith('http://') || current.link_url.startsWith('https://'))
      ? current.link_url
      : buildBannerWhatsAppUrl(current)

  const prevSlide = (e) => {
    e.stopPropagation()
    e.preventDefault()
    setIndex((prev) => (prev - 1 + banners.length) % banners.length)
  }

  const nextSlide = (e) => {
    e.stopPropagation()
    e.preventDefault()
    setIndex((prev) => (prev + 1) % banners.length)
  }

  return (
    <div
      className="relative rounded-xl border overflow-hidden flex items-center justify-between gap-3 px-4 py-2.5"
      style={{
        background: 'var(--dark-800)',
        borderColor: 'var(--dark-border)',
        color: '#FFFFFF',
      }}
    >
      <a
        href={targetHref}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-3 min-w-0 flex-1 group"
      >
        {hasImage ? (
          <img
            src={current.image_url}
            alt={current.alt_text || current.company_name || current.advertiser_name}
            className="h-10 w-auto max-w-[140px] object-contain rounded bg-white/10 p-1 flex-shrink-0"
            onError={() => setBrokenIds((prev) => ({ ...prev, [current.id]: true }))}
          />
        ) : (
          <span
            className="px-2.5 py-1 rounded text-xs font-bold flex-shrink-0"
            style={{ background: 'var(--gold-dim)', color: 'var(--gold-primary)' }}
          >
            {current.company_name || current.advertiser_name || 'ANUNCIO'}
          </span>
        )}

        <div className="min-w-0">
          <p className="text-xs font-semibold truncate group-hover:underline">
            {current.alt_text || current.company_name || current.advertiser_name}
          </p>
          <p className="text-[11px] truncate" style={{ color: 'rgba(255,255,255,0.6)' }}>
            {current.advertiser_name}
            {current.company_name ? ` · ${current.company_name}` : ''}
          </p>
        </div>

        {current.link_url ? (
          <ExternalLink size={14} className="flex-shrink-0 opacity-70" />
        ) : (
          <MessageCircle size={14} className="flex-shrink-0 text-emerald-400" />
        )}
      </a>

      {banners.length > 1 && (
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={prevSlide}
            className="p-1 rounded hover:bg-white/10"
            aria-label="Anterior"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="text-[10px] px-1 opacity-75">
            {(index % banners.length) + 1}/{banners.length}
          </span>
          <button
            type="button"
            onClick={nextSlide}
            className="p-1 rounded hover:bg-white/10"
            aria-label="Siguiente"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
