import { useEffect } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import { clsx } from 'clsx'

const STATUS_STYLES = {
  active:      'badge-green',
  approved:    'badge-green',
  paid:        'badge-green',
  disbursed:   'badge-green',
  matured:     'badge-green',
  pending:     'badge-amber',
  submitted:   'badge-amber',
  in_review:   'badge-amber',
  prospect:    'badge-amber',
  overdue:     'badge-red',
  defaulted:   'badge-red',
  rejected:    'badge-red',
  paused:      'badge-red',
  cancelled:   'badge-red',
  suspended:   'badge-red',
  blacklist:   'badge-red',
  written_off: 'badge-red',
  expired:     'badge-gray',
  inactive:    'badge-gray',
  withdrawn:   'badge-gray',
}

export function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase()
  const cls = STATUS_STYLES[key] || 'badge-gray'
  return (
    <span className={clsx('badge uppercase', cls)}>
      {status || '—'}
    </span>
  )
}

export function Spinner({ size = 16, className = '' }) {
  return (
    <span
      className={clsx(
        'inline-block rounded-full border-2 border-current border-t-transparent animate-spin',
        className
      )}
      style={{ width: size, height: size }}
      role="status"
      aria-label="Cargando"
    />
  )
}

export function Field({ label, required = false, children, className = '' }) {
  return (
    <div className={clsx('space-y-1', className)}>
      {label && (
        <label className="block text-xs font-medium text-hpa-slate-7">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      {children}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const widthClass = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size] || 'max-w-lg'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.6)' }}
      onClick={onClose}
    >
      <div
        className={clsx(
          'w-full rounded-xl bg-white border border-hpa-slate-2 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col',
          widthClass
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-hpa-slate-2 flex items-center justify-between">
          <h3 className="text-base font-bold text-hpa-slate-9">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-hpa-slate-5 hover:bg-hpa-slate-1"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-hpa-slate-2 bg-hpa-slate-1 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

export function Pagination({ page = 1, pages = 1, total = 0, limit = 20, onChange }) {
  if (!pages || pages <= 1) return null
  const from = (page - 1) * limit + 1
  const to = Math.min(total || page * limit, page * limit)

  return (
    <div className="px-4 py-3 border-t border-hpa-slate-2 flex items-center justify-between text-xs text-hpa-slate-6 flex-wrap gap-2">
      <span>
        Mostrando {from}–{to} de {total || to} registros
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={page <= 1}
          onClick={() => onChange?.(page - 1)}
        >
          <ChevronLeft size={14} /> Anterior
        </button>
        <span className="px-2 font-semibold">
          {page} / {pages}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={page >= pages}
          onClick={() => onChange?.(page + 1)}
        >
          Siguiente <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}

export function Empty({ icon: Icon, title, desc }) {
  return (
    <div className="py-10 px-4 text-center space-y-1.5">
      {Icon && <Icon size={24} className="mx-auto text-hpa-slate-4 mb-1" />}
      <p className="text-sm font-semibold text-hpa-slate-8">{title || 'Sin registros'}</p>
      {desc && <p className="text-xs text-hpa-slate-5 max-w-md mx-auto">{desc}</p>}
    </div>
  )
}

export function Tabs({ tabs = [], active, onChange }) {
  return (
    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-hpa-slate-1 border border-hpa-slate-2">
      {tabs.map((t) => {
        const isAct = t.id === active
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange?.(t.id)}
            className={clsx(
              'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer',
              isAct
                ? 'bg-white text-hpa-slate-9 shadow-sm'
                : 'text-hpa-slate-6 hover:text-hpa-slate-9'
            )}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
