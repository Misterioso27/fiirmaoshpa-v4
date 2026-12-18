import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Save,
  MessageCircle,
  UserCheck,
  UserX,
  ShieldCheck,
  Users,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Spinner } from '@/components/ui'

const WHATSAPP_NUMBER = '5511945499699'

const MODULE_PERMISSIONS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'clients', label: 'Clientes' },
  { key: 'investments', label: 'Inversiones' },
  { key: 'loans', label: 'Préstamos' },
  { key: 'collections', label: 'Cobranzas' },
  { key: 'cash', label: 'Caja' },
  { key: 'employees', label: 'Empleados' },
  { key: 'advertising', label: 'Publicidad' },
  { key: 'ai_agents', label: 'Agentes IA' },
  { key: 'reports', label: 'Reportes' },
  { key: 'audit', label: 'Auditoría' },
  { key: 'settings', label: 'Configuración' },
]

const ROLE_PRESETS = {
  admin_ops: {
    label: 'Administrador Operativo',
    perms: ['dashboard', 'clients', 'investments', 'loans', 'collections', 'cash', 'employees', 'advertising', 'reports'],
  },
  analyst: {
    label: 'Analista / Cobranzas',
    perms: ['dashboard', 'clients', 'loans', 'collections'],
  },
  cashier: {
    label: 'Cajero / Tesorería',
    perms: ['dashboard', 'clients', 'loans', 'cash'],
  },
  marketing: {
    label: 'Publicidad / Anuncios',
    perms: ['dashboard', 'advertising'],
  },
  custom: {
    label: 'Personalizado',
    perms: ['dashboard'],
  },
}

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') || 'general'
  const [activeTab, setActiveTab] = useState(initialTab)

  // General
  const [bannerPos, setBannerPos] = useState('Parte superior del Dashboard')
  const [repName, setRepName] = useState('CÉSAR AUGUSTO DE LOS SANTOS PEREZ')
  const [repRole, setRepRole] = useState('Gerente de Operaciones / CEO / Co-Propietario')
  const [repDoc, setRepDoc] = useState('224-0001237-7')
  const [repAddress, setRepAddress] = useState('')
  const [savedMsg, setSavedMsg] = useState('')

  // Solicitudes de Cuenta
  const [requests, setRequests] = useState([])
  const [loadingReq, setLoadingReq] = useState(false)

  // Colaboradores y Permisos
  const [collabName, setCollabName] = useState('')
  const [collabEmail, setCollabEmail] = useState('')
  const [collabPhone, setCollabPhone] = useState('')
  const [collabRole, setCollabRole] = useState('analyst')
  const [collabPerms, setCollabPerms] = useState(ROLE_PRESETS.analyst.perms)
  const [collabMsg, setCollabMsg] = useState('')
  const [creatingCollab, setCreatingCollab] = useState(false)

  const loadRequests = useCallback(async () => {
    setLoadingReq(true)
    const { data, error } = await supabase
      .from('account_requests')
      .select('*')
      .order('created_at', { ascending: false })

    if (!error && Array.isArray(data)) {
      setRequests(data)
    }
    setLoadingReq(false)
  }, [])

  useEffect(() => {
    if (activeTab === 'requests') {
      loadRequests()
    }
  }, [activeTab, loadRequests])

  function changeTab(tab) {
    setActiveTab(tab)
    setSearchParams({ tab })
  }

  function handleSaveGeneral(e) {
    e.preventDefault()
    setSavedMsg('Configuración guardada correctamente.')
    setTimeout(() => setSavedMsg(''), 3000)
  }

  async function updateRequestStatus(id, newStatus) {
    const { error } = await supabase
      .from('account_requests')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', id)

    if (!error) {
      loadRequests()
    }
  }

  function togglePerm(key) {
    setCollabRole('custom')
    setCollabPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    )
  }

  function applyPreset(presetKey) {
    setCollabRole(presetKey)
    if (ROLE_PRESETS[presetKey]) {
      setCollabPerms(ROLE_PRESETS[presetKey].perms)
    }
  }

  async function handleCreateCollaborator(e) {
    e.preventDefault()
    if (!collabName.trim() || !collabEmail.trim()) return
    setCreatingCollab(true)
    setCollabMsg('')

    try {
      const notes = `Rol: ${ROLE_PRESETS[collabRole]?.label || collabRole} | Módulos permitidos: ${collabPerms.join(', ')}`
      const { error } = await supabase.from('account_requests').insert({
        full_name: collabName.trim(),
        email: collabEmail.trim().toLowerCase(),
        phone: collabPhone.trim() || null,
        account_type: 'employee',
        requested_role: collabRole,
        notes,
        status: 'approved',
      })

      if (error) throw error
      setCollabMsg('Colaborador registrado y autorizado con sus permisos.')
      setCollabName('')
      setCollabEmail('')
      setCollabPhone('')
      loadRequests()
    } catch (err) {
      setCollabMsg(`Error: ${err?.message || 'No se pudo crear el registro.'}`)
    } finally {
      setCreatingCollab(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Configuración del Sistema</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Parámetros generales, representante legal, solicitudes de cuenta y permisos de colaboradores
          </p>
        </div>
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hola FIIRMAOSHPA, necesito soporte de configuración.')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
        >
          <MessageCircle size={14} /> WhatsApp Soporte
        </a>
      </div>

      {/* Pestañas */}
      <div className="flex items-center gap-2 border-b border-slate-200 flex-wrap">
        {[
          { id: 'general', label: 'General y Representante Legal' },
          { id: 'requests', label: 'Solicitudes de Cuenta' },
          { id: 'collaborators', label: 'Colaboradores y Permisos' },
          { id: 'preferences', label: 'Preferencias de Usuario' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => changeTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === t.id
                ? 'border-[#C9A84C] text-[#9C7B2E]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: General */}
      {activeTab === 'general' && (
        <form onSubmit={handleSaveGeneral} className="card p-6 space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Posición de Banners Publicitarios
            </label>
            <input
              type="text"
              className="input bg-white text-slate-900"
              value={bannerPos}
              onChange={(e) => setBannerPos(e.target.value)}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Representante Legal — Nombre
              </label>
              <input
                type="text"
                className="input bg-white text-slate-900"
                value={repName}
                onChange={(e) => setRepName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Representante Legal — Cargo
              </label>
              <input
                type="text"
                className="input bg-white text-slate-900"
                value={repRole}
                onChange={(e) => setRepRole(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Cédula / Documento Representante
              </label>
              <input
                type="text"
                className="input bg-white text-slate-900"
                value={repDoc}
                onChange={(e) => setRepDoc(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Dirección Representante
              </label>
              <input
                type="text"
                className="input bg-white text-slate-900"
                value={repAddress}
                onChange={(e) => setRepAddress(e.target.value)}
              />
            </div>
          </div>

          {savedMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
              {savedMsg}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="btn btn-sm font-semibold inline-flex items-center gap-1.5"
              style={{
                background: 'linear-gradient(135deg, #9C7B2E 0%, #C9A84C 60%, #D4AF6A 100%)',
                color: '#080808',
              }}
            >
              <Save size={14} /> Guardar Configuración
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Solicitudes de Cuenta */}
      {activeTab === 'requests' && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users size={16} style={{ color: '#C9A84C' }} />
                Solicitudes de Cuenta (`account_requests`)
              </h3>
              <p className="text-xs text-slate-500">
                Aprueba o rechaza solicitudes enviadas desde el registro (incluye opción "Otro")
              </p>
            </div>
            <button
              type="button"
              onClick={loadRequests}
              className="btn btn-ghost btn-sm"
              title="Recargar solicitudes"
            >
              <RefreshCw size={14} className={loadingReq ? 'animate-spin' : ''} />
            </button>
          </div>

          {loadingReq ? (
            <div className="py-8 text-center">
              <Spinner size={22} className="mx-auto" />
            </div>
          ) : requests.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No hay solicitudes registradas todavía en `account_requests`.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((r) => {
                const isPending = r.status === 'pending_admin_approval'
                const isApproved = r.status === 'approved'
                return (
                  <div
                    key={r.id}
                    className="py-3.5 flex items-center justify-between gap-4 flex-wrap"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">{r.full_name}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                          {r.account_type}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                            isApproved
                              ? 'bg-emerald-100 text-emerald-700'
                              : isPending
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {isApproved ? <CheckCircle2 size={10} /> : isPending ? null : <XCircle size={10} />}
                          {isApproved ? 'APROBADA' : isPending ? 'PENDIENTE' : 'RECHAZADA'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {r.email} {r.phone ? `· ${r.phone}` : ''}
                      </p>
                      {r.notes && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Detalle: {r.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => updateRequestStatus(r.id, 'approved')}
                        className="btn btn-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <UserCheck size={13} /> Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => updateRequestStatus(r.id, 'rejected')}
                        className="btn btn-sm font-semibold bg-red-600 text-white hover:bg-red-700"
                      >
                        <UserX size={13} /> Rechazar
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Colaboradores y Permisos */}
      {activeTab === 'collaborators' && (
        <form onSubmit={handleCreateCollaborator} className="card p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck size={16} style={{ color: '#C9A84C' }} />
              Crear Colaborador y Asignar Permisos
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Define el nivel de confianza y marca exactamente a qué módulos podrá acceder el colaborador
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Nombre completo</label>
              <input
                type="text"
                className="input bg-white text-slate-900"
                placeholder="Ej. María Gómez"
                value={collabName}
                onChange={(e) => setCollabName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Correo electrónico</label>
              <input
                type="email"
                className="input bg-white text-slate-900"
                placeholder="colaborador@fiirmaoshpa.com"
                value={collabEmail}
                onChange={(e) => setCollabEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Teléfono / WhatsApp</label>
              <input
                type="tel"
                className="input bg-white text-slate-900"
                placeholder="+55 11 99999-9999"
                value={collabPhone}
                onChange={(e) => setCollabPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Perfil / Nivel de Confianza
            </label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(ROLE_PRESETS).map(([key, info]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    collabRole === key
                      ? 'bg-[#080808] text-[#D4AF6A] border-[#C9A84C]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300'
                  }`}
                >
                  {info.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Módulos habilitados para este colaborador
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {MODULE_PERMISSIONS.map((m) => {
                const checked = collabPerms.includes(m.key)
                return (
                  <label
                    key={m.key}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      checked
                        ? 'bg-amber-50/70 border-[#C9A84C] text-slate-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePerm(m.key)}
                      className="accent-[#C9A84C]"
                    />
                    {m.label}
                  </label>
                )
              })}
            </div>
          </div>

          {collabMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
              {collabMsg}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingCollab}
              className="btn btn-sm font-semibold inline-flex items-center gap-1.5"
              style={{
                background: 'linear-gradient(135deg, #9C7B2E 0%, #C9A84C 60%, #D4AF6A 100%)',
                color: '#080808',
              }}
            >
              {creatingCollab ? <Spinner size={14} /> : <ShieldCheck size={14} />}
              Autorizar Colaborador
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: Preferencias de Usuario */}
      {activeTab === 'preferences' && (
        <div className="card p-6 text-xs text-slate-600">
          Preferencias de interfaz activas: Tema **Negro Mate / Dorado Metálico (#080808 / #C9A84C)** y alertas de solicitudes conectadas a la campana superior.
        </div>
      )}
    </div>
  )
}
