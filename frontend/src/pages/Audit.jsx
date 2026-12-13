import { useState, useEffect, useCallback } from 'react'
import { ShieldCheck, Search, MessageCircle, RefreshCw } from 'lucide-react'
import { supabase, fmtDate } from '@/lib/supabase'
import { Empty, Pagination, Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildAuditWhatsAppUrl(log = null) {
  const msg = log
    ? `Hola FIIRMAOSHPA, consulta de auditoría sobre evento "${log.action || 'registro'}" en entidad "${log.table_name || log.entity || 'sistema'}" (Ref: ${log.id?.slice(0, 8) || 'N/A'}).`
    : 'Hola FIIRMAOSHPA, contacto desde el módulo de Auditoría para verificación de registros.'
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Audit() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, pages: 1 })
  const [notice, setNotice] = useState('')

  const loadLogs = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    setNotice('')
    try {
      let q = supabase
        .from('audit_logs')
        .select('*', { count: 'exact' })
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })

      if (search.trim()) {
        const s = search.trim().replace(/%/g, '')
        q = q.or(`action.ilike.%${s}%,table_name.ilike.%${s}%,entity.ilike.%${s}%,actor_email.ilike.%${s}%`)
      }

      const from = (page - 1) * 20
      const { data, count, error } = await q.range(from, from + 19)

      if (error) {
        setLogs([])
        setPagination({ total: 0, pages: 1 })
        setNotice('La tabla audit_logs aún no tiene registros o requiere permisos en Supabase.')
      } else {
        setLogs(data || [])
        setPagination({
          total: count || 0,
          pages: Math.max(1, Math.ceil((count || 0) / 20)),
        })
      }
    } catch (err) {
      console.error('Error cargando auditoría:', err)
      setLogs([])
      setPagination({ total: 0, pages: 1 })
    }
    setLoading(false)
  }, [companyId, search, page])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Auditoría y Trazabilidad</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            {pagination.total || 0} eventos registrados en el historial del sistema
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" className="btn btn-ghost" onClick={loadLogs} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
          <a
            href={buildAuditWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-hpa-slate-4" />
          <input
            className="input pl-8"
            placeholder="Buscar por acción, tabla, entidad o usuario..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        {notice && <p className="text-xs text-amber-700 mt-2">{notice}</p>}
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Acción</th>
                <th>Entidad / Tabla</th>
                <th>Usuario / Actor</th>
                <th>Detalle</th>
                <th>Fecha</th>
                <th className="text-right">Soporte</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <Spinner size={20} className="mx-auto" />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <Empty
                      icon={ShieldCheck}
                      title="Sin eventos de auditoría"
                      desc="No se encontraron registros de auditoría para el filtro actual."
                    />
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="font-mono text-xs font-semibold uppercase">
                      {log.action || 'evento'}
                    </td>
                    <td className="text-xs font-medium text-hpa-slate-8">
                      {log.table_name || log.entity || '—'}
                    </td>
                    <td className="text-xs text-hpa-slate-6">
                      {log.actor_email || log.user_email || log.user_id || 'Sistema'}
                    </td>
                    <td className="text-xs text-hpa-slate-6 max-w-xs truncate">
                      {typeof log.details === 'string'
                        ? log.details
                        : JSON.stringify(log.new_data || log.details || log.metadata || {})}
                    </td>
                    <td className="text-xs text-hpa-slate-5">
                      {fmtDate(log.created_at)}
                    </td>
                    <td className="text-right">
                      <a
                        href={buildAuditWhatsAppUrl(log)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm btn-icon text-emerald-600"
                        title="Consultar por WhatsApp"
                      >
                        <MessageCircle size={13} />
                      </a>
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
    </div>
  )
}
