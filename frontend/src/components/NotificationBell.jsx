import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, UserPlus, CheckCircle2, Clock } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export default function NotificationBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState([])
  const ref = useRef(null)

  const loadNotifications = useCallback(async () => {
    const { data, error } = await supabase
      .from('account_requests')
      .select('id, full_name, email, account_type, notes, status, created_at')
      .eq('status', 'pending_admin_approval')
      .order('created_at', { ascending: false })
      .limit(10)

    if (!error && Array.isArray(data)) {
      setPending(data)
    }
  }, [])

  useEffect(() => {
    loadNotifications()
    const timer = setInterval(loadNotifications, 20000)
    return () => clearInterval(timer)
  }, [loadNotifications])

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v)
          if (!open) loadNotifications()
        }}
        className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg border border-amber-500/30 bg-[#141414] text-[#D4AF6A] hover:bg-[#1f1f1f] transition-colors cursor-pointer"
        title="Notificaciones y Solicitudes de Cuenta"
      >
        <Bell size={15} />
        {pending.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {pending.length}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-80 rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden z-50"
        >
          <div className="px-4 py-2.5 bg-[#080808] flex items-center justify-between">
            <span className="text-xs font-bold text-[#D4AF6A]">
              Notificaciones ({pending.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate('/settings?tab=requests')
              }}
              className="text-[11px] font-semibold text-white/80 hover:text-white cursor-pointer"
            >
              Ver todas
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {pending.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                <CheckCircle2 size={18} className="text-emerald-500" />
                <span>No hay solicitudes pendientes</span>
              </div>
            ) : (
              pending.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate('/settings?tab=requests')
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-amber-50/60 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <UserPlus size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {item.full_name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{item.email}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold uppercase">
                        {item.account_type}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-medium">
                        <Clock size={10} /> Pendiente
                      </span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
