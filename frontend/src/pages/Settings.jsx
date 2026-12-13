import { useState, useEffect, useCallback } from 'react'
import { Settings as SettingsIcon, Save, Building2, ShieldCheck, MessageCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Field, Spinner, Tabs } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

function buildSettingsWhatsAppUrl() {
  const msg = 'Hola FIIRMAOSHPA, contacto desde Configuración del sistema para soporte o validación.'
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Settings() {
  const { user, preferences, updatePreferences } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'

  const [tab, setTab] = useState('general')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [bannerPosition, setBannerPosition] = useState('footer')
  const [legalRep, setLegalRep] = useState({
    legal_rep_nombre: 'CÉSAR AUGUSTO DE LOS SANTOS PEREZ',
    legal_rep_cargo: 'Gerente de Operaciones / CEO / Co-Propietario',
    legal_rep_cedula: '224-0001237-7',
    legal_rep_direccion: '',
  })

  const loadConfig = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      const { data } = await supabase
        .from('system_config')
        .select('key, value')
        .eq('company_id', companyId)
        .in('key', [
          'banner_position',
          'legal_rep_nombre',
          'legal_rep_cargo',
          'legal_rep_cedula',
          'legal_rep_direccion',
        ])

      const map = {}
      ;(data || []).forEach((row) => {
        map[row.key] = row.value
      })

      if (map.banner_position) setBannerPosition(map.banner_position)
      setLegalRep((prev) => ({
        legal_rep_nombre: map.legal_rep_nombre || prev.legal_rep_nombre,
        legal_rep_cargo: map.legal_rep_cargo || prev.legal_rep_cargo,
        legal_rep_cedula: map.legal_rep_cedula || prev.legal_rep_cedula,
        legal_rep_direccion: map.legal_rep_direccion || prev.legal_rep_direccion,
      }))
    } catch (err) {
      console.error('Error cargando configuración:', err)
    }
    setLoading(false)
  }, [companyId])

  useEffect(() => {
    loadConfig()
  }, [loadConfig])

  async function saveConfig(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const entries = [
        { key: 'banner_position', value: bannerPosition, type: 'string' },
        { key: 'legal_rep_nombre', value: legalRep.legal_rep_nombre, type: 'string' },
        { key: 'legal_rep_cargo', value: legalRep.legal_rep_cargo, type: 'string' },
        { key: 'legal_rep_cedula', value: legalRep.legal_rep_cedula, type: 'string' },
        { key: 'legal_rep_direccion', value: legalRep.legal_rep_direccion, type: 'string' },
      ].map((item) => ({
        company_id: companyId,
        key: item.key,
        value: item.value,
        type: item.type,
        updated_by: user?.id || null,
        updated_at: new Date().toISOString(),
      }))

      for (const entry of entries) {
        const { error } = await supabase
          .from('system_config')
          .upsert(entry, { onConflict: 'company_id,key' })
        if (error) throw error
      }

      alert('✅ Configuración guardada correctamente.')
    } catch (err) {
      alert('❌ Error al guardar configuración: ' + err.message)
    }
    setSaving(false)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Configuración del Sistema</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            Parámetros generales, representante legal y preferencias de interfaz
          </p>
        </div>
        <a
          href={buildSettingsWhatsAppUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-ghost text-emerald-700"
        >
          <MessageCircle size={14} /> WhatsApp Soporte
        </a>
      </div>

      <Tabs
        tabs={[
          { id: 'general', label: 'General y Representante Legal' },
          { id: 'prefs',   label: 'Preferencias de Usuario' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? (
        <div className="card py-12 text-center">
          <Spinner size={20} className="mx-auto" />
        </div>
      ) : tab === 'general' ? (
        <form onSubmit={saveConfig} className="card p-5 space-y-4">
          <Field label="Posición de Banners Publicitarios">
            <select
              className="select"
              value={bannerPosition}
              onChange={(e) => setBannerPosition(e.target.value)}
            >
              <option value="footer">Pie de página (footer)</option>
              <option value="header">Encabezado (header)</option>
              <option value="sidebar">Barra lateral (sidebar)</option>
              <option value="dashboard_top">Parte superior del Dashboard</option>
            </select>
          </Field>

          <div className="form-row">
            <Field label="Representante Legal — Nombre">
              <input
                className="input"
                value={legalRep.legal_rep_nombre}
                onChange={(e) => setLegalRep((r) => ({ ...r, legal_rep_nombre: e.target.value }))}
              />
            </Field>
            <Field label="Representante Legal — Cargo">
              <input
                className="input"
                value={legalRep.legal_rep_cargo}
                onChange={(e) => setLegalRep((r) => ({ ...r, legal_rep_cargo: e.target.value }))}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Cédula / Documento Representante">
              <input
                className="input"
                value={legalRep.legal_rep_cedula}
                onChange={(e) => setLegalRep((r) => ({ ...r, legal_rep_cedula: e.target.value }))}
              />
            </Field>
            <Field label="Dirección Representante">
              <input
                className="input"
                value={legalRep.legal_rep_direccion}
                onChange={(e) => setLegalRep((r) => ({ ...r, legal_rep_direccion: e.target.value }))}
              />
            </Field>
          </div>

          <div className="pt-2 flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Spinner size={14} /> : <Save size={14} />}
              Guardar Configuración
            </button>
          </div>
        </form>
      ) : (
        <div className="card p-5 space-y-4">
          <div className="form-row">
            <Field label="Idioma de Interfaz">
              <select
                className="select"
                value={preferences?.language || 'es'}
                onChange={(e) => updatePreferences({ language: e.target.value })}
              >
                <option value="es">Español (ES)</option>
                <option value="br">Português (BR)</option>
                <option value="en">English (EN)</option>
              </select>
            </Field>
            <Field label="Tamaño de Fuente">
              <select
                className="select"
                value={preferences?.font_size || 'normal'}
                onChange={(e) => updatePreferences({ font_size: e.target.value })}
              >
                <option value="small">Pequeña</option>
                <option value="normal">Normal</option>
                <option value="large">Grande</option>
              </select>
            </Field>
          </div>
        </div>
      )}
    </div>
  )
}
