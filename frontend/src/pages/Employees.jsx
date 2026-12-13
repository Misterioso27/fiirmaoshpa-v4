import { useState, useEffect, useCallback } from 'react'
import { Users, Plus, Edit2, MessageCircle, Search } from 'lucide-react'
import { supabase, fmtDate } from '@/lib/supabase'
import { StatusBadge, Modal, Field, Pagination, Empty, Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildEmployeeWhatsAppUrl(emp) {
  const name = emp?.full_name || `${emp?.first_name || ''} ${emp?.last_name || ''}`.trim() || 'Colaborador'
  const role = emp?.position || emp?.role_title || 'Equipo'
  const msg = `Hola FIIRMAOSHPA, contacto operativo sobre colaborador: ${name} (${role}).`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Employees() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const branchId  = user?.branch?.id  || 'b0000000-0000-4000-8000-000000000001'

  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, pages: 1 })
  const [showModal, setShowModal] = useState(false)
  const [selected, setSelected] = useState(null)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    position: '',
    department: 'Operaciones',
    status: 'active',
  })

  const loadEmployees = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      let q = supabase
        .from('employees')
        .select('*', { count: 'exact' })
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })

      if (search.trim()) {
        const s = search.trim().replace(/%/g, '')
        q = q.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,position.ilike.%${s}%,department.ilike.%${s}%`)
      }

      const from = (page - 1) * 20
      const { data, count, error } = await q.range(from, from + 19)
      if (error) throw error

      setEmployees(data || [])
      setPagination({
        total: count || 0,
        pages: Math.max(1, Math.ceil((count || 0) / 20)),
      })
    } catch (err) {
      console.error('Error cargando empleados:', err)
    }
    setLoading(false)
  }, [companyId, search, page])

  useEffect(() => {
    loadEmployees()
  }, [loadEmployees])

  function fc(k, v) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  function openNew() {
    setSelected(null)
    setForm({
      full_name: '',
      email: '',
      phone: '',
      position: '',
      department: 'Operaciones',
      status: 'active',
    })
    setShowModal(true)
  }

  function openEdit(emp) {
    setSelected(emp)
    setForm({
      full_name: emp.full_name || '',
      email: emp.email || '',
      phone: emp.phone || '',
      position: emp.position || '',
      department: emp.department || 'Operaciones',
      status: emp.status || 'active',
    })
    setShowModal(true)
  }

  async function save() {
    setSaving(true)
    try {
      if (!form.full_name.trim()) {
        throw new Error('Ingresa el nombre completo del colaborador.')
      }

      const payload = {
        company_id: companyId,
        branch_id: branchId,
        full_name: form.full_name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        position: form.position.trim() || null,
        department: form.department.trim() || 'Operaciones',
        status: form.status || 'active',
        updated_at: new Date().toISOString(),
      }

      if (selected?.id) {
        const { error } = await supabase
          .from('employees')
          .update(payload)
          .eq('id', selected.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('employees')
          .insert({ ...payload, created_by: user?.id || null })
        if (error) throw error
      }

      setShowModal(false)
      setSelected(null)
      loadEmployees()
    } catch (err) {
      alert('❌ ' + err.message)
    }
    setSaving(false)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Empleados y Equipo</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            {pagination.total || 0} colaboradores registrados en la organización
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={buildEmployeeWhatsAppUrl({})}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp RRHH
          </a>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={15} /> Nuevo Empleado
          </button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-hpa-slate-4" />
          <input
            className="input pl-8"
            placeholder="Buscar por nombre, correo, cargo o área..."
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
                <th>Colaborador</th>
                <th>Cargo / Área</th>
                <th>Contacto</th>
                <th>Estado</th>
                <th>Alta</th>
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
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <Empty
                      icon={Users}
                      title="Sin empleados registrados"
                      desc="Agrega colaboradores con el botón Nuevo Empleado."
                    />
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id}>
                    <td>
                      <p className="font-medium text-hpa-slate-9">{emp.full_name}</p>
                      <p className="text-xs text-hpa-slate-5">{emp.email || '—'}</p>
                    </td>
                    <td>
                      <p className="text-sm text-hpa-slate-8">{emp.position || 'Colaborador'}</p>
                      <p className="text-xs text-hpa-slate-5">{emp.department || 'General'}</p>
                    </td>
                    <td className="text-xs font-mono">{emp.phone || '—'}</td>
                    <td>
                      <StatusBadge status={emp.status || 'active'} />
                    </td>
                    <td className="text-xs text-hpa-slate-5">
                      {fmtDate(emp.created_at)}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={buildEmployeeWhatsAppUrl(emp)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm btn-icon text-emerald-600"
                          title="Contactar por WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm btn-icon"
                          onClick={() => openEdit(emp)}
                          title="Editar colaborador"
                        >
                          <Edit2 size={13} />
                        </button>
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
        title={selected ? 'Editar Empleado' : 'Nuevo Empleado'}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner size={14} /> : 'Guardar'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nombre Completo" required>
            <input
              className="input"
              value={form.full_name}
              onChange={(e) => fc('full_name', e.target.value)}
            />
          </Field>

          <div className="form-row">
            <Field label="Correo Electrónico">
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => fc('email', e.target.value)}
              />
            </Field>
            <Field label="Teléfono">
              <input
                type="tel"
                className="input"
                value={form.phone}
                onChange={(e) => fc('phone', e.target.value)}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Cargo / Puesto">
              <input
                className="input"
                value={form.position}
                onChange={(e) => fc('position', e.target.value)}
              />
            </Field>
            <Field label="Departamento / Área">
              <input
                className="input"
                value={form.department}
                onChange={(e) => fc('department', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Estado">
            <select
              className="select"
              value={form.status}
              onChange={(e) => fc('status', e.target.value)}
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
              <option value="suspended">Suspendido</option>
            </select>
          </Field>
        </div>
      </Modal>
    </div>
  )
}
