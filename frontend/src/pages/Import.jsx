import { useState } from 'react'
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, MessageCircle, Download } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Field, Spinner } from '@/components/ui'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const TEMPLATES = {
  clients: 'first_name,last_name,national_id,phone_primary,email,address,city\nJuan,Perez,001-0000000-1,8095550101,juan@ejemplo.com,Calle Principal 10,Santo Domingo',
  loans: 'client_id,loan_code,currency,principal_amount,interest_rate_monthly,term_months,total_installments,installment_amount,total_payable,status\n,LN-2026-9001,DOP,50000,10,3,3,21666.67,65000,active',
  investments: 'client_id,investment_code,currency,principal_amount,monthly_rate,term_months,payout_frequency,status\n,INV-2026-9001,DOP,100000,2.5,6,monthly,active',
  cash_movements: 'type,currency,amount,method,reference,description\nin,DOP,15000,transfer,TRF-1001,Abono recibido',
}

function buildImportWhatsAppUrl(targetTable, importedCount) {
  const msg = `Hola FIIRMAOSHPA, soporte de importación de datos (Tabla: ${targetTable}${importedCount > 0 ? `, ${importedCount} registros importados` : ''}).`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

function parseCsvLine(line) {
  const result = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    const next = line[i + 1]
    if (ch === '"' && inQuotes && next === '"') {
      current += '"'
      i += 1
    } else if (ch === '"') {
      inQuotes = !inQuotes
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

function parseCsvText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length < 2) return { headers: [], rows: [] }

  const headers = parseCsvLine(lines[0]).map((h) => h.replace(/^\uFEFF/, ''))
  const rows = lines.slice(1).map((line) => {
    const values = parseCsvLine(line)
    const obj = {}
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? ''
    })
    return obj
  })

  return { headers, rows }
}

export default function Import() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const branchId  = user?.branch?.id  || 'b0000000-0000-4000-8000-000000000001'

  const [targetTable, setTargetTable] = useState('clients')
  const [csvText, setCsvText] = useState(TEMPLATES.clients)
  const [importing, setImporting] = useState(false)
  const [resultMsg, setResultMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [importedCount, setImportedCount] = useState(0)

  function handleTableChange(nextTable) {
    setTargetTable(nextTable)
    setCsvText(TEMPLATES[nextTable] || '')
    setResultMsg('')
    setErrorMsg('')
  }

  function handleFileUpload(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = (e) => {
      setCsvText(String(e.target?.result || ''))
      setResultMsg('')
      setErrorMsg('')
    }
    reader.readAsText(file)
  }

  function downloadTemplate() {
    const content = TEMPLATES[targetTable] || ''
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `plantilla-${targetTable}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleImport() {
    setImporting(true)
    setResultMsg('')
    setErrorMsg('')

    try {
      const { rows } = parseCsvText(csvText)
      if (!rows.length) {
        throw new Error('No se encontraron filas de datos en el CSV. Incluye encabezado y al menos una fila.')
      }

      const normalizedRows = rows.map((r) => {
        if (targetTable === 'clients') {
          return {
            company_id: companyId,
            branch_id: branchId,
            client_code: r.client_code || `CL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            first_name: r.first_name || 'Cliente',
            last_name: r.last_name || '',
            national_id: r.national_id || null,
            phone_primary: r.phone_primary || null,
            email: r.email || null,
            address: r.address || null,
            city: r.city || null,
            status: r.status || 'active',
            kyc_status: 'pending',
            risk_level: 'low',
            internal_score: 650,
            created_by: user?.id || null,
          }
        }

        if (targetTable === 'loans') {
          const principal = parseFloat(r.principal_amount) || 0
          const totalPayable = parseFloat(r.total_payable) || principal
          return {
            company_id: companyId,
            branch_id: branchId,
            client_id: r.client_id || null,
            loan_code: r.loan_code || `LN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            currency: r.currency || 'DOP',
            principal_amount: principal,
            interest_rate_monthly: parseFloat(r.interest_rate_monthly) || 10,
            term_months: parseFloat(r.term_months) || 3,
            total_installments: parseInt(r.total_installments, 10) || 3,
            installment_amount: parseFloat(r.installment_amount) || (totalPayable / 3),
            total_payable: totalPayable,
            balance_principal: principal,
            balance_interest: Math.max(0, totalPayable - principal),
            balance_total: totalPayable,
            status: r.status || 'active',
            created_by: user?.id || null,
          }
        }

        if (targetTable === 'investments') {
          const principal = parseFloat(r.principal_amount) || 0
          return {
            company_id: companyId,
            branch_id: branchId,
            client_id: r.client_id || null,
            investment_code: r.investment_code || `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            currency: r.currency || 'DOP',
            principal_amount: principal,
            current_balance: parseFloat(r.current_balance) || principal,
            monthly_rate: parseFloat(r.monthly_rate) || 2.5,
            term_months: parseInt(r.term_months, 10) || 6,
            payout_frequency: r.payout_frequency || 'monthly',
            status: r.status || 'active',
            created_by: user?.id || null,
          }
        }

        return {
          company_id: companyId,
          branch_id: branchId,
          type: r.type === 'out' ? 'out' : 'in',
          movement_type: r.movement_type || (r.type === 'out' ? 'out' : 'in'),
          currency: r.currency || 'DOP',
          amount: parseFloat(r.amount) || 0,
          method: r.method || 'cash',
          reference: r.reference || null,
          description: r.description || 'Importación CSV',
          created_by: user?.id || null,
        }
      })

      const { data, error } = await supabase
        .from(targetTable)
        .insert(normalizedRows)
        .select('id')

      if (error) throw new Error(error.message)

      const count = data?.length || normalizedRows.length
      setImportedCount(count)
      setResultMsg(`Se importaron ${count} registro(s) correctamente en "${targetTable}".`)
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo completar la importación.')
    }

    setImporting(false)
  }

  const previewParsed = parseCsvText(csvText)

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">Importación de Datos (CSV)</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            Carga masiva de clientes, préstamos, inversiones o movimientos de caja
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" className="btn btn-ghost" onClick={downloadTemplate}>
            <Download size={14} /> Descargar Plantilla
          </button>
          <a
            href={buildImportWhatsAppUrl(targetTable, importedCount)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp Soporte
          </a>
        </div>
      </div>

      <div className="card p-5 space-y-4">
        <div className="form-row">
          <Field label="Tabla Destino">
            <select
              className="select"
              value={targetTable}
              onChange={(e) => handleTableChange(e.target.value)}
            >
              <option value="clients">Clientes (clients)</option>
              <option value="loans">Préstamos (loans)</option>
              <option value="investments">Inversiones (investments)</option>
              <option value="cash_movements">Movimientos de Caja (cash_movements)</option>
            </select>
          </Field>

          <Field label="Subir Archivo CSV">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
            />
          </Field>
        </div>

        <Field label="Contenido CSV (separado por comas)">
          <textarea
            className="input font-mono text-xs"
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
        </Field>

        <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-hpa-slate-6">
          <span>
            Filas detectadas para importar: <strong>{previewParsed.rows.length}</strong>
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleImport}
            disabled={importing || previewParsed.rows.length === 0}
          >
            {importing ? <Spinner size={14} /> : <Upload size={14} />}
            {importing ? 'Importando...' : 'Importar Registros'}
          </button>
        </div>

        {resultMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 size={15} /> {resultMsg}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertTriangle size={15} /> {errorMsg}
          </div>
        )}
      </div>
    </div>
  )
}
