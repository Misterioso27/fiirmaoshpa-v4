import { useState, useEffect, useCallback } from 'react'
import { Plus, CreditCard, Calculator, Upload, ShieldAlert,
         CheckCircle2, Edit2, CheckSquare, XSquare, DollarSign, Building2, FileCheck2, MessageCircle } from 'lucide-react'
import { db, supabase, fmt, fmtDate } from '@/lib/supabase'
import { StatusBadge, Modal, Field, Pagination, Empty, Spinner, Tabs } from '@/components/ui'
import BankTransferInfo from '@/components/BankTransferInfo'
import useAuthStore from '@/store/auth'

const WHATSAPP_NUMBER = '5511945499699'

const CURRENCIES = {
  DOP: { symbol: 'RD$', label: 'Peso Dominicano', flag: '🇩🇴' },
  BRL: { symbol: 'R$',  label: 'Real Brasileño',  flag: '🇧🇷' },
  USD: { symbol: '$',   label: 'Dólar Americano', flag: '🇺🇸' },
  EUR: { symbol: '€',   label: 'Euro',            flag: '🇪🇺' },
  GBP: { symbol: '£',   label: 'Libra Esterlina', flag: '🇬🇧' },
}

// ── Representante legal — valores por defecto; se sobreescriben con lo guardado en Settings (system_config) ──
const REPRESENTANTE_LEGAL_DEFAULT = {
  nombre: 'CÉSAR AUGUSTO DE LOS SANTOS PEREZ',
  cargo: 'Gerente de Operaciones / CEO / Co-Propietario',
  cedula: '224-0001237-7',
  direccion: '_______________________________________________',
}

async function resolverRepresentanteLegal(companyId) {
  try {
    const { data } = await supabase
      .from('system_config')
      .select('key, value')
      .eq('company_id', companyId)
      .in('key', ['legal_rep_nombre', 'legal_rep_cargo', 'legal_rep_cedula', 'legal_rep_direccion'])
    const map = {}
    ;(data || []).forEach(r => { map[r.key] = r.value })
    return {
      nombre:    map.legal_rep_nombre    || REPRESENTANTE_LEGAL_DEFAULT.nombre,
      cargo:     map.legal_rep_cargo     || REPRESENTANTE_LEGAL_DEFAULT.cargo,
      cedula:    map.legal_rep_cedula    || REPRESENTANTE_LEGAL_DEFAULT.cedula,
      direccion: map.legal_rep_direccion || REPRESENTANTE_LEGAL_DEFAULT.direccion,
    }
  } catch (e) {
    console.error(e)
    return REPRESENTANTE_LEGAL_DEFAULT
  }
}

// ── Firma y sello de la empresa (subidos a Supabase Storage) ────
const FIRMA_URL = 'https://ylodmopafxauvwurfweh.supabase.co/storage/v1/object/public/documents/Firmas/a0000000-0000-4000-8000-000000000001/firma-cesar.png'
const SELLO_URL = 'https://ylodmopafxauvwurfweh.supabase.co/storage/v1/object/public/documents/Sellos/a0000000-0000-4000-8000-000000000001/sello-empresa.png'

function fmtCurrency(amount, currency = 'DOP') {
  const c = CURRENCIES[currency] || CURRENCIES.DOP
  return `${c.symbol} ${parseFloat(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function buildLoanWhatsAppUrl(item, isLoanRecord = false) {
  const code = isLoanRecord
    ? (item?.loan_code || 'Préstamo')
    : (item?.application_code || 'Solicitud')
  const clientName = `${item?.clients?.first_name || ''} ${item?.clients?.last_name || ''}`.trim() || 'Cliente'
  const currency = item?.currency || 'DOP'
  const rawAmount = isLoanRecord
    ? (item?.balance_total ?? item?.principal_amount ?? 0)
    : (item?.approved_amount || item?.amount_requested || 0)
  const msg = `Hola FIIRMAOSHPA, contacto sobre ${isLoanRecord ? 'préstamo' : 'solicitud'} ${code} (${clientName}) por ${fmtCurrency(rawAmount, currency)}.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

function calcularEstructura({ monto, tasaMensual, meses, cuotasManual, frecuencia, ingresoNeto, fechaInicio, currency = 'DOP' }) {
  if (!monto || !tasaMensual) return { cuotas: [], error: '', warning: '', montoCuota: 0, totalCuotas: 0, totalInteres: 0, totalPagar: 0 }
  const p = parseFloat(monto)
  const rm = parseFloat(tasaMensual) / 100
  const mesesNum = parseFloat(meses) || 3
  let cuotasSugeridas = 0, diasPorPeriodo = 30, etiqueta = 'Cuota'
  if (frecuencia === 'weekly')        { cuotasSugeridas = mesesNum === 2.5 ? 10 : 12; diasPorPeriodo = 7;  etiqueta = 'Semana'   }
  else if (frecuencia === 'biweekly') { cuotasSugeridas = mesesNum === 2.5 ? 5  : 6;  diasPorPeriodo = 15; etiqueta = 'Quincena' }
  else                                { cuotasSugeridas = Math.round(mesesNum);        diasPorPeriodo = 30; etiqueta = 'Mes'      }
  const totalCuotas = cuotasManual && parseInt(cuotasManual) > 0 ? parseInt(cuotasManual) : cuotasSugeridas
  if (totalCuotas <= 0) return { cuotas: [], error: 'Número de cuotas inválido', warning: '', montoCuota: 0, totalCuotas: 0, totalInteres: 0, totalPagar: 0 }
  const totalInteres = Math.round(p * rm * 3 * 100) / 100
  const totalPagar   = Math.round((p + totalInteres) * 100) / 100
  const montoCuota   = Math.round((totalPagar / totalCuotas) * 100) / 100
  let errorMsg = '', warningMsg = ''
  const ingresoNum = parseFloat(String(ingresoNeto || '0').replace(/,/g, ''))
  if (ingresoNum > 0 && montoCuota > 0) {
    const cuotaMensualEq = frecuencia === 'weekly' ? montoCuota * 4.333 : frecuencia === 'biweekly' ? montoCuota * 2 : montoCuota
    const limite30 = ingresoNum * 0.30
    const exceso   = parseFloat((cuotaMensualEq - limite30).toFixed(2))
    if (cuotaMensualEq > limite30) {
      if (exceso <= 1000) warningMsg = `⚠️ Requiere Autorización: La cuota mensual equivalente es ${fmtCurrency(cuotaMensualEq, currency)}, excede el límite del 30% (${fmtCurrency(limite30, currency)}) por ${fmtCurrency(exceso, currency)}.`
      else                errorMsg   = `❌ Bloqueado: La cuota mensual equivalente es ${fmtCurrency(cuotaMensualEq, currency)}, supera la capacidad de pago por ${fmtCurrency(exceso, currency)}.`
    }
  }
  const base = fechaInicio ? new Date(fechaInicio) : new Date()
  const listado = []
  let saldo = totalPagar
  for (let i = 1; i <= totalCuotas; i++) {
    const fechaVenc = new Date(base)
    if (frecuencia === 'monthly') fechaVenc.setMonth(fechaVenc.getMonth() + i)
    else fechaVenc.setDate(fechaVenc.getDate() + diasPorPeriodo * i)
    saldo = i === totalCuotas ? 0 : Math.max(0, Math.round((saldo - montoCuota) * 100) / 100)
    listado.push({
      num: i, label: `${etiqueta} ${i}`,
      fechaVenc:    fechaVenc.toLocaleDateString('es-DO', { day: '2-digit', month: 'short', year: 'numeric' }),
      fechaVencISO: fechaVenc.toISOString().split('T')[0],
      monto: montoCuota,
      principal:     Math.round((p / totalCuotas) * 100) / 100,
      interes:       Math.round((totalInteres / totalCuotas) * 100) / 100,
      saldoRestante: saldo,
    })
  }
  return { cuotas: listado, error: errorMsg, warning: warningMsg, montoCuota, totalCuotas, totalInteres, totalPagar }
}

function numeroALetras(n) {
  const unidades = ['','UNO','DOS','TRES','CUATRO','CINCO','SEIS','SIETE','OCHO','NUEVE',
    'DIEZ','ONCE','DOCE','TRECE','CATORCE','QUINCE','DIECISÉIS','DIECISIETE','DIECIOCHO','DIECINUEVE']
  const decenas  = ['','','VEINTE','TREINTA','CUARENTA','CINCUENTA','SESENTA','SETENTA','OCHENTA','NOVENTA']
  const centenas = ['','CIEN','DOSCIENTOS','TRESCIENTOS','CUATROCIENTOS','QUINIENTOS',
    'SEISCIENTOS','SETECIENTOS','OCHOCIENTOS','NOVECIENTOS']
  const MESES   = ['','ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
  const DIAS_ORD = ['','PRIMERO','DOS','TRES','CUATRO','CINCO','SEIS','SIETE','OCHO','NUEVE','DIEZ',
    'ONCE','DOCE','TRECE','CATORCE','QUINCE','DIECISÉIS','DIECISIETE','DIECIOCHO','DIECINUEVE','VEINTE',
    'VEINTIUNO','VEINTIDÓS','VEINTITRÉS','VEINTICUATRO','VEINTICINCO','VEINTISÉIS','VEINTISIETE',
    'VEINTIOCHO','VEINTINUEVE','TREINTA','TREINTA Y UNO']

  function centToStr(c) {
    if (c === 0) return ''
    if (c < 20)  return unidades[c]
    if (c < 100) {
      const d = Math.floor(c / 10), u = c % 10
      return u === 0 ? decenas[d] : (d === 2 ? 'VEINTI' + unidades[u] : decenas[d] + ' Y ' + unidades[u])
    }
    if (c === 100) return 'CIEN'
    const ch = Math.floor(c / 100), resto = c % 100
    return centenas[ch] + (resto > 0 ? ' ' + centToStr(resto) : '')
  }

  function intToStr(num) {
    if (num === 0)     return 'CERO'
    if (num < 1000)    return centToStr(num)
    if (num < 1000000) {
      const miles = Math.floor(num / 1000), resto = num % 1000
      const mStr  = miles === 1 ? 'MIL' : centToStr(miles) + ' MIL'
      return mStr + (resto > 0 ? ' ' + centToStr(resto) : '')
    }
    return num.toLocaleString()
  }

  const partes = String(parseFloat(n).toFixed(2)).split('.')
  const entero = parseInt(partes[0])
  const cents  = partes[1] || '00'
  return { str: intToStr(entero), cents, MESES, DIAS_ORD }
}

// ── Resuelve el nombre de quien gestionó el caso (aprobó, o si no, quien creó la solicitud) ──
async function resolverGestor(item) {
  const gestorId = item.approved_by || item.created_by
  if (!gestorId) return null
  try {
    const { data } = await supabase.from('profiles').select('full_name').eq('id', gestorId).maybeSingle()
    return data?.full_name || null
  } catch { return null }
}

async function generarPagare(item) {
  const gestorNombre = await resolverGestor(item)
  const REPRESENTANTE_LEGAL = await resolverRepresentanteLegal(item.company_id || 'a0000000-0000-4000-8000-000000000001')

  const ai      = item.ai_analysis || {}
  const cliente = `${item.clients?.first_name || ''} ${item.clients?.last_name || ''}`.trim().toUpperCase()
  const cedula  = item.clients?.national_id || '_______________'
  const domicilio = item.clients?.address
    ? `${item.clients.address}, ${item.clients.city || ''}, República Dominicana`
    : '_______________________________________________'

  const monto    = parseFloat(item.approved_amount || item.amount_requested || 0)
  const currency = item.currency || 'DOP'
  const sym      = CURRENCIES[currency]?.symbol || 'RD$'
  const cuotas   = parseInt(ai.total_periods || item.approved_term || 3)
  const frecuencia = ai.frequency || 'monthly'
  const freqLabel  = { weekly: 'semanales', biweekly: 'quincenales', monthly: 'mensuales' }[frecuencia] || 'mensuales'
  const freqDias   = { weekly: 7, biweekly: 15, monthly: 30 }[frecuencia] || 30

  const hoy = new Date()
  const { str: montoStr, cents, MESES, DIAS_ORD } = numeroALetras(monto)
  const diaHoy = hoy.getDate()
  const mesHoy = hoy.getMonth() + 1
  const anioHoy = hoy.getFullYear()

  const aniosTexto = {
    2025: 'DOS MIL VEINTICINCO', 2026: 'DOS MIL VEINTISÉIS',
    2027: 'DOS MIL VEINTISIETE', 2028: 'DOS MIL VEINTIOCHO',
    2029: 'DOS MIL VEINTINUEVE', 2030: 'DOS MIL TREINTA',
  }

  const fechaPrimer = new Date(hoy)
  if (frecuencia === 'monthly') fechaPrimer.setMonth(fechaPrimer.getMonth() + 1)
  else fechaPrimer.setDate(fechaPrimer.getDate() + freqDias)

  const fechaUltimo = new Date(hoy)
  if (frecuencia === 'monthly') fechaUltimo.setMonth(fechaUltimo.getMonth() + cuotas)
  else fechaUltimo.setDate(fechaUltimo.getDate() + freqDias * cuotas)

  const fmtFechaLarga = (d) => {
    const dia = d.getDate(), mes = d.getMonth() + 1, anio = d.getFullYear()
    return `${DIAS_ORD[dia]} (${dia}) días del mes de ${MESES[mes].charAt(0) + MESES[mes].slice(1).toLowerCase()} del año ${aniosTexto[anio] || anio} (${anio})`
  }

  const fmtFechaCorta = (d) => d.toLocaleDateString('es-DO', { day: '2-digit', month: 'long', year: 'numeric' })

  const montoFormateado = monto.toLocaleString('en-US', { minimumFractionDigits: 2 })
  const cuotasTexto = { 1:'UNA',2:'DOS',3:'TRES',4:'CUATRO',5:'CINCO',6:'SEIS',7:'SIETE',8:'OCHO',9:'NUEVE',10:'DIEZ',11:'ONCE',12:'DOCE' }[cuotas] || String(cuotas)

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Pagaré Notarial — ${item.application_code || ''}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 13.5px; line-height: 1.8; color: #000; background: #fff; }
  .page { position: relative; max-width: 780px; margin: 0 auto; padding: 50px 60px; }
  .header { text-align: center; margin-bottom: 30px; }
  .logo-outer { border: 3px double #000; display: inline-block; padding: 10px 30px; margin-bottom: 12px; }
  .logo-name { font-size: 15px; font-weight: 900; letter-spacing: 3px; text-transform: uppercase; }
  .logo-sub  { font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: #333; }
  .titulo { font-size: 16px; font-weight: 900; text-transform: uppercase; letter-spacing: 2px; margin: 16px 0 4px; text-decoration: underline; }
  .acto   { font-size: 12px; color: #333; margin-bottom: 20px; }
  .cuerpo { text-align: justify; }
  .cuerpo p { margin-bottom: 16px; }
  .ref-box { border: 1px solid #ccc; padding: 8px 14px; font-size: 11px; color: #555; margin-bottom: 20px; display: flex; justify-content: space-between; }
  .gold-sep { border: none; border-top: 2px solid #C9A84C; margin: 20px 0; }
  .gestor-box { font-size: 10px; color: #777; text-align: right; margin-top: 4px; }
  .firma-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 50px; margin-top: 30px; }
  .firma-box { text-align: center; }
  .firma-linea { border-top: 1px solid #000; padding-top: 8px; margin-top: 70px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
  .firma-cargo { font-size: 11px; font-weight: 400; color: #333; margin-top: 2px; }
  .endoso-empresa { margin-top: 55px; padding-top: 18px; border-top: 1px dashed #C9A84C; display: flex; align-items: center; justify-content: center; gap: 24px; }
  .endoso-sello-img { width: 90px; height: 90px; object-fit: contain; flex-shrink: 0; }
  .endoso-firma-img { height: 60px; object-fit: contain; }
  .endoso-texto { text-align: center; }
  .endoso-texto .nombre { font-size: 12px; font-weight: 700; text-transform: uppercase; border-top: 1px solid #000; padding-top: 4px; min-width: 260px; }
  .endoso-texto .cargo { font-size: 10px; color: #555; margin-top: 2px; }
  .endoso-texto .label { font-size: 9px; color: #999; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
  @media print {
    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    .page { padding: 30px 40px; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="logo-outer">
      <div class="logo-name">Financiera e Inversiones Irmaos HPA SRL</div>
      <div class="logo-sub">RNC: 133-36415-8 · Registro Mercantil: 327047SD</div>
    </div>
    <div class="titulo">Pagaré Notarial Auténtico</div>
    <div class="acto">Acto No. ____________</div>
  </div>
  <div class="ref-box">
    <span>Referencia: <strong>${item.application_code || '—'}</strong></span>
    <span>Fecha: <strong>${fmtFechaCorta(hoy)}</strong></span>
    <span>Moneda: <strong>${currency}</strong></span>
  </div>
  ${gestorNombre ? `<div class="gestor-box">Gestionado por: ${gestorNombre}</div>` : ''}
  <hr class="gold-sep">
  <div class="cuerpo">
    <p>En la ciudad de <strong>Santo Domingo, Distrito Nacional, República Dominicana</strong>, a los <strong>${DIAS_ORD[diaHoy]} (${diaHoy})</strong> días del mes de <strong>${MESES[mesHoy].charAt(0) + MESES[mesHoy].slice(1).toLowerCase()}</strong> del año <strong>${aniosTexto[anioHoy] || anioHoy} (${anioHoy})</strong>, por ante mí, <strong>DOCTOR GERIS RODOLFO LEÓN ENCARNACIÓN</strong>, Abogado Notario Público, de los del Número para el Distrito Nacional, miembro activo del Colegio de Notarios de la República Dominicana, con matrícula Número cinco mil doscientos cuatro (5204), dominicano, mayor de edad, casado, portador de la Cédula de Identidad y Electoral Número Cero, uno, uno, guión, cero, cero, cero, tres, dos, nueve, cero, guión, uno (011-0003290-1), con estudio profesional abierto en la calle Juan Enrique Dunant Número (154), Miraflores, Santo Domingo, Distrito Nacional, República Dominicana; asistido de los testigos que al final del presente acto se mencionan,</p>
    <p><strong>COMPARECIÓ</strong> libre y voluntariamente el/la <strong>SEÑOR/A ${cliente}</strong>, dominicano/a, mayor de edad, portador/a de la Cédula de Identidad y Electoral Número <strong>${cedula}</strong>, con domicilio y residencia declarados en <strong>${domicilio}</strong>; y me ha declarado dicho compareciente lo siguiente:</p>
    <p><strong>Que él/ella se declara DEUDOR/A de la Financiera e Inversiones Irmaos HPA SRL</strong>, representada legalmente por el señor <strong>${REPRESENTANTE_LEGAL.nombre}</strong>, ${REPRESENTANTE_LEGAL.cargo}, dominicano, mayor de edad, portador de la Cédula de Identidad y Electoral Número <strong>${REPRESENTANTE_LEGAL.cedula}</strong>, con domicilio en <strong>${REPRESENTANTE_LEGAL.direccion}</strong>, por la suma de <strong>${montoStr} PESOS DOMINICANOS CON ${cents}/100 (${sym}${montoFormateado})</strong>, suma esta que será pagada en un período de <strong>${cuotasTexto} (${cuotas}) cuotas ${freqLabel}</strong>, comenzando a partir del día <strong>${fmtFechaLarga(fechaPrimer)}</strong> y concluyendo el <strong>${fmtFechaLarga(fechaUltimo)}</strong>.</p>
    <p>El compareciente me ha manifestado que acepta darle al presente acto la fuerza ejecutoria prevista en el artículo 545 (quinientos cuarenta y cinco) del Código de Procedimiento Civil Dominicano, y que queda expresamente acordado que si por cualquier circunstancia el compareciente (Deudor/a) no pagare en la fecha convenida al vencimiento de las cuotas, desde la fecha del retraso devengará una mora al tipo del <strong>Cuarenta y cinco por ciento (45%) mensual</strong>, más comisiones y gastos, hasta que quede totalmente liquidada la deuda, en cuyo caso la <strong>Financiera e Inversiones Irmaos HPA SRL</strong> (en calidad de acreedor) exigirá la totalidad del crédito adeudado, más las moras correspondientes al tiempo transcurrido posterior al término de este pagaré.</p>
    <p>Asimismo, el compareciente expresa que para el fiel cumplimiento de lo declarado y aceptado en el presente acto, afecta todos sus bienes muebles e inmuebles, presentes y futuros.</p>
    <p><strong>HECHO</strong> en mi estudio el día, mes y año indicados en cabeza del presente acto, en presencia de los testigos Señores <strong>BERNARDO ALEXANDER LOPEZ BAEZ</strong> y <strong>ALTAGRACIA RODRÍGUEZ CRUCETA</strong>, dominicanos, mayores de edad, solteros, portadores de las Cédulas de Identidad y Electorales Números Cero, Cero, Uno, Guión, Uno, cinco, Tres, Dos, Nueve, Seis, Nueve, Guión, Cero (001-1532969-0) y Cuatro, Cero, Dos, Guión, Dos, Cuatro, Cinco, Seis, Cuatro, Dos, Uno, Guión, Siete (402-2456421-7), respectivamente, domiciliados en la Calle Bonaire Número Doscientos Cuarenta y Tres (243), Residencial Ana Iris I, Apartamento Número Uno, Letra A (1-A) el primero, y Calle Bonaire, Número 243, Residencial Ana Iris I, Casa Número 1, ambos en el sector Alma Rosa I, Municipio Santo Domingo Este, Provincia Santo Domingo, República Dominicana; testigos instrumentales requeridos al efecto, libres de todas tachas y excepciones que establece la ley, de todo lo cual he redactado el presente pagaré, que ha sido leído en alta voz al compareciente y a los testigos, quienes lo han aprobado y firmado por ante mí y junto conmigo, de todo lo cual doy fe y verdadero testimonio de manera expresa, formal y solemne, levantando el presente pagaré notarial.</p>
    <p style="text-align:center;font-weight:700;margin-top:10px">Notario Público que certifica y da fe.</p>
  </div>
  <div class="firma-grid">
    <div class="firma-box"><div class="firma-linea">${cliente}</div><div class="firma-cargo">COMPARECIENTE</div></div>
    <div class="firma-box"><div class="firma-linea">KELVIN JOSE CRUZ ARACENA</div><div class="firma-cargo">TESTIGO</div></div>
  </div>
  <div class="firma-grid" style="margin-top:50px">
    <div class="firma-box"><div class="firma-linea">BERNARDO ALEXANDER LOPEZ BAEZ</div><div class="firma-cargo">TESTIGO</div></div>
    <div class="firma-box"><div class="firma-linea">DOCTOR GERIS RODOLFO LEON ENCARNACIÓN</div><div class="firma-cargo">NOTARIO PÚBLICO</div></div>
  </div>
  <div class="endoso-empresa">
    <img src="${SELLO_URL}" class="endoso-sello-img" alt="Sello" />
    <img src="${FIRMA_URL}" class="endoso-firma-img" alt="Firma" />
    <div class="endoso-texto">
      <div class="label">Endosado por la Financiera</div>
      <div class="nombre">${REPRESENTANTE_LEGAL.nombre}</div>
      <div class="cargo">${REPRESENTANTE_LEGAL.cargo}</div>
    </div>
  </div>
</div>
<script>window.onload = function() { window.print() }</script>
</body>
</html>`

  const ventana = window.open('', '_blank', 'width=900,height=750')
  if (ventana) { ventana.document.write(html); ventana.document.close() }
}

export default function Loans() {
  const { user } = useAuthStore()
  const companyId = user?.company?.id || 'a0000000-0000-4000-8000-000000000001'
  const branchId  = user?.branch?.id  || 'b0000000-0000-4000-8000-000000000001'
  const isClient  = user?.role?.code === 'client'

  const [tab, setTab]                               = useState('applications')
  const [items, setItems]                           = useState([])
  const [loading, setLoading]                       = useState(true)
  const [page, setPage]                             = useState(1)
  const [pagination, setPagination]                 = useState({})
  const [status, setStatus]                         = useState('')
  const [showModal, setShowModal]                   = useState(false)
  const [showApproveModal, setShowApproveModal]     = useState(false)
  const [showDisbursalModal, setShowDisbursalModal] = useState(false)
  const [approveItem, setApproveItem]               = useState(null)
  const [disbursalItem, setDisbursalItem]           = useState(null)
  const [approveForm, setApproveForm]               = useState({})
  const [disbursalForm, setDisbursalForm]           = useState({ method: 'cash', currency: 'DOP' })
  const [approveSaving, setApproveSaving]           = useState(false)
  const [disbursalSaving, setDisbursalSaving]       = useState(false)
  const [bankAccounts, setBankAccounts]             = useState([])
  const [form, setForm]       = useState({ type: 'personal', currency: 'DOP', frequency: 'monthly', term_months: 3, rate_monthly: 10, cuotas_manual: '' })
  const [saving, setSaving]   = useState(false)
  const [selected, setSelected] = useState(null)
  const [clients, setClients]   = useState([])
  const [analisis, setAnalisis] = useState({ cuotas: [], error: '', warning: '', montoCuota: 0, totalCuotas: 0, totalInteres: 0, totalPagar: 0 })
  const [showSchedule, setShowSchedule] = useState(false)
  const [uploading, setUploading]       = useState(false)
  const [idDocUrl, setIdDocUrl]         = useState('')
  const [myClientId, setMyClientId]     = useState(null)
  const [resolvingClient, setResolvingClient] = useState(isClient)
  const [uploadingPagareId, setUploadingPagareId] = useState(null)
  const [confirmingPagareId, setConfirmingPagareId] = useState(null)
  const [showBankInfo, setShowBankInfo] = useState(false)

  // ── Si el usuario es rol Cliente, resuelve su client_id una sola vez ──
  useEffect(() => {
    if (!isClient || !user?.id) { setResolvingClient(false); return }
    (async () => {
      try {
        const c = await db.getClientByUserId(user.id)
        setMyClientId(c?.id || null)
      } catch (e) { console.error(e) }
      setResolvingClient(false)
    })()
  }, [isClient, user?.id])

  useEffect(() => {
    setAnalisis(calcularEstructura({
      monto: form.amount_requested, tasaMensual: form.rate_monthly,
      meses: form.term_months, cuotasManual: form.cuotas_manual,
      frecuencia: form.frequency || 'monthly',
      ingresoNeto: form.monthly_income ? String(form.monthly_income) : '',
      fechaInicio: new Date().toISOString(), currency: form.currency || 'DOP',
    }))
  }, [form.amount_requested, form.rate_monthly, form.term_months, form.frequency, form.monthly_income, form.cuotas_manual, form.currency])

  const approveAnalisis = approveForm.approved_amount && approveForm.approved_rate
    ? calcularEstructura({ monto: approveForm.approved_amount, tasaMensual: approveForm.approved_rate, meses: approveForm.approved_term || 3, cuotasManual: approveForm.cuotas_manual, frecuencia: approveForm.frequency || 'monthly', fechaInicio: approveForm.disbursement_date, currency: approveForm.currency || 'DOP' })
    : { cuotas: [], montoCuota: 0, totalCuotas: 0, totalInteres: 0, totalPagar: 0 }

  const load = useCallback(async () => {
    if (!companyId) return
    if (isClient && resolvingClient) return
    if (isClient && !myClientId) { setItems([]); setPagination({}); setLoading(false); return }
    setLoading(true)
    try {
      if (tab === 'applications') {
        const data = await db.getLoanApplications({ page, limit: 20, status, companyId, clientId: isClient ? myClientId : null })
        setItems(data.applications || []); setPagination(data.pagination || {})
      } else {
        const data = await db.getLoans({ page, limit: 20, status, companyId, clientId: isClient ? myClientId : null })
        setItems(data.loans || []); setPagination(data.pagination || {})
      }
    } catch (e) { console.error(e) }
    setLoading(false)
  }, [tab, page, status, companyId, isClient, myClientId, resolvingClient])

  useEffect(() => { load() }, [load])

  function fc(k, v)  { setForm(f => ({ ...f, [k]: v })) }
  function afc(k, v) { setApproveForm(f => ({ ...f, [k]: v })) }
  function dfc(k, v) { setDisbursalForm(f => ({ ...f, [k]: v })) }

  async function fetchClients() {
    try {
      const { data: cls } = await supabase.from('clients').select('id, first_name, last_name, client_code').eq('company_id', companyId).eq('status', 'active').limit(100)
      if (cls) setClients(cls)
    } catch (e) { console.error(e) }
  }

  async function fetchBankAccounts() {
    try {
      const { data } = await supabase.from('bank_accounts').select('id, label, bank_name, account_number, currency, is_primary, pix_key, swift_bic').eq('company_id', companyId).eq('is_active', true).order('is_primary', { ascending: false })
      if (data) setBankAccounts(data)
    } catch (e) { console.error(e) }
  }

  async function openNew() {
    if (isClient) {
      setForm({ type: 'personal', currency: 'DOP', frequency: 'monthly', term_months: 3, rate_monthly: 10, cuotas_manual: '', client_id: myClientId || '' })
      setSelected(null); setIdDocUrl(''); setShowSchedule(false); setShowModal(true)
      return
    }
    setForm({ type: 'personal', currency: 'DOP', frequency: 'monthly', term_months: 3, rate_monthly: 10, cuotas_manual: '' })
    setSelected(null); setIdDocUrl(''); setShowSchedule(false); setShowModal(true)
    await fetchClients()
  }

  async function openEdit(item) {
    if (isClient) return
    if (tab === 'loans') {
      const nuevoStatus = prompt(
        `Editar estado del préstamo ${item.loan_code}\n(active / overdue / paid / defaulted / written_off)`,
        item.status
      )
      if (nuevoStatus && nuevoStatus !== item.status) {
        try {
          await supabase.from('loans').update({ status: nuevoStatus }).eq('id', item.id)
          load()
        } catch (err) { alert(err.message) }
      }
      return
    }
    setForm({ client_id: item.client_id, type: item.type, currency: item.currency || 'DOP', amount_requested: item.amount_requested, term_months: item.term_months, purpose: item.purpose, monthly_income: item.monthly_income, analyst_notes: item.analyst_notes, frequency: item.ai_analysis?.frequency || 'monthly', rate_monthly: item.ai_analysis?.rate_monthly || 10, cuotas_manual: item.ai_analysis?.total_periods || '' })
    setSelected(item); setShowModal(true)
    await fetchClients()
  }

  function openApprove(item) {
    if (isClient) return
    setApproveItem(item)
    setApproveForm({ approved_amount: item.amount_requested, approved_rate: item.ai_analysis?.rate_monthly || 10, approved_term: item.term_months, frequency: item.ai_analysis?.frequency || 'monthly', currency: item.currency || 'DOP', cuotas_manual: item.ai_analysis?.total_periods || '', disbursement_date: new Date().toISOString().split('T')[0], conditions: '' })
    setShowApproveModal(true)
  }

  async function openDisbursal(item) {
    if (isClient) return
    setDisbursalItem(item)
    setDisbursalForm({ method: 'cash', currency: item.currency || item.ai_analysis?.currency || 'DOP', bank_account_id: '', reference: '', notes: '', disbursement_date: new Date().toISOString().split('T')[0] })
    setShowDisbursalModal(true)
    await fetchBankAccounts()
  }

  async function uploadIdDoc(file) {
    if (!file) return
    setUploading(true)
    try {
      const ext = file.name.split('.').pop()
      const path = `loan-docs/${companyId}/${Date.now()}.${ext}`
      const { error: err } = await supabase.storage.from('documents').upload(path, file, { upsert: true })
      if (err) throw err
      const { data: urlData } = supabase.storage.from('documents').getPublicUrl(path)
      setIdDocUrl(urlData.publicUrl); fc('id_doc_url', urlData.publicUrl)
    } catch { alert('Error al subir documento.') }
    setUploading(false)
  }

  // ── FASE B: cliente sube su Pagaré ya firmado ─────────────
  async function uploadSignedPagare(item, file) {
    if (!file) return
    setUploadingPagareId(item.id)
    try {
      const ext = file.name.split('.').pop()
      const path = `loan-docs/${companyId}/signed-pagare/${item.id}-${Date.now()}.${ext}`
      const { error: err } = await supabase.storage.from('documents').upload(path, file, { upsert: true })
      if (err) throw err
      const { data: urlData } = supabase.storage.from('documents').getPublicUrl(path)
      const nuevoAi = {
        ...(item.ai_analysis || {}),
        signed_pagare_url: urlData.publicUrl,
        signed_pagare_uploaded_at: new Date().toISOString(),
        pagare_confirmed: false,
      }
      await supabase.from('loan_applications').update({ ai_analysis: nuevoAi }).eq('id', item.id)
      alert('✅ Pagaré firmado subido. Queda pendiente de confirmación por el equipo.')
      load()
    } catch (err) { alert('❌ Error al subir el pagaré firmado: ' + err.message) }
    setUploadingPagareId(null)
  }

  // ── FASE B: staff confirma el Pagaré recibido ─────────────
  async function confirmSignedPagare(item) {
    if (isClient) return
    setConfirmingPagareId(item.id)
    try {
      const nuevoAi = { ...(item.ai_analysis || {}), pagare_confirmed: true, pagare_confirmed_by: user.id, pagare_confirmed_at: new Date().toISOString() }
      await supabase.from('loan_applications').update({ ai_analysis: nuevoAi }).eq('id', item.id)
      load()
    } catch (err) { alert('❌ ' + err.message) }
    setConfirmingPagareId(null)
  }

  async function save() {
    if (analisis.error) return
    setSaving(true)
    try {
      const clientIdToUse = isClient ? myClientId : form.client_id
      const reqs = isClient
        ? [['amount_requested','Monto'],['term_months','Plazo'],['purpose','Propósito'],['monthly_income','Ingreso']]
        : [['client_id','Cliente'],['amount_requested','Monto'],['term_months','Plazo'],['purpose','Propósito'],['monthly_income','Ingreso']]
      for (const [c, l] of reqs) { if (!form[c]) throw new Error(`El campo "${l}" es obligatorio`) }
      if (isClient && !clientIdToUse) throw new Error('No se pudo identificar tu registro de cliente. Contacta a soporte.')
      if (selected?.id) {
        if (isClient) throw new Error('No tienes permiso para editar solicitudes.')
        await supabase.from('loan_applications').update({ purpose: form.purpose, analyst_notes: form.analyst_notes || null, monthly_income: parseFloat(form.monthly_income), type: form.type }).eq('id', selected.id)
      } else {
        const estadoInicial = analisis.warning ? 'in_review' : 'submitted'
        await db.createLoanApplication({
          client_id: clientIdToUse, product_id: form.product_id || null, type: form.type || 'personal',
          amount_requested: parseFloat(form.amount_requested), currency: form.currency || 'DOP',
          term_months: parseFloat(form.term_months), purpose: form.purpose,
          monthly_income: parseFloat(form.monthly_income),
          analyst_notes: analisis.warning ? `[AUTORIZACIÓN REQUERIDA]: ${form.analyst_notes || ''}` : form.analyst_notes || null,
          ai_analysis: { frequency: form.frequency, rate_monthly: parseFloat(form.rate_monthly), total_periods: analisis.totalCuotas, cuota_individual: analisis.montoCuota, total_interes: analisis.totalInteres, total_pagar: analisis.totalPagar, id_doc_url: idDocUrl || null, requiere_autorizacion: !!analisis.warning, cronograma: analisis.cuotas.map(c => ({ num: c.num, fecha: c.fechaVencISO, monto: c.monto })) },
          status: estadoInicial,
        }, companyId, branchId, user.id)
      }
      setShowModal(false); setSelected(null); load()
    } catch (err) { alert(err.message) }
    setSaving(false)
  }

  async function confirmApproval() {
    if (isClient) return
    setApproveSaving(true)
    try {
      const monto = parseFloat(approveForm.approved_amount), tasa = parseFloat(approveForm.approved_rate), meses = parseFloat(approveForm.approved_term)
      if (!monto || monto <= 0) throw new Error('Monto aprobado inválido')
      if (!tasa  || tasa  <= 0) throw new Error('Tasa mensual inválida')
      if (!meses || meses <= 0) throw new Error('Plazo en meses inválido')
      const calc = calcularEstructura({ monto, tasaMensual: tasa, meses, cuotasManual: approveForm.cuotas_manual, frecuencia: approveForm.frequency || 'monthly', fechaInicio: approveForm.disbursement_date, currency: approveForm.currency || 'DOP' })
      const nuevoAi = { ...(approveItem.ai_analysis || {}), frequency: approveForm.frequency || 'monthly', rate_monthly: tasa, total_periods: calc.totalCuotas, cuota_individual: calc.montoCuota, total_interes: calc.totalInteres, total_pagar: calc.totalPagar, approved_at: new Date().toISOString(), cronograma: calc.cuotas.map(c => ({ num: c.num, fecha: c.fechaVencISO, monto: c.monto })) }
      const { error } = await supabase.from('loan_applications').update({ status: 'approved', approved_amount: monto, approved_rate: tasa, approved_term: meses, currency: approveForm.currency || 'DOP', approved_by: user.id, approved_at: new Date().toISOString(), analyst_notes: approveForm.conditions ? `[CONDICIONES]: ${approveForm.conditions}` : approveItem.analyst_notes, ai_analysis: nuevoAi }).eq('id', approveItem.id)
      if (error) throw error
      alert('✅ Solicitud aprobada.')
      setShowApproveModal(false); setApproveItem(null); load()
    } catch (err) { alert('❌ ' + err.message) }
    setApproveSaving(false)
  }

  async function confirmDisbursal() {
    if (isClient) return
    setDisbursalSaving(true)
    try {
      const monto = parseFloat(disbursalItem.approved_amount || disbursalItem.amount_requested || 0)
      const tasa  = parseFloat(disbursalItem.approved_rate   || disbursalItem.ai_analysis?.rate_monthly || 10)
      const meses = parseFloat(disbursalItem.approved_term   || disbursalItem.term_months || 3)
      const freq  = disbursalItem.ai_analysis?.frequency     || 'monthly'
      const cur   = disbursalForm.currency || disbursalItem.currency || 'DOP'
      const calc  = calcularEstructura({ monto, tasaMensual: tasa, meses, cuotasManual: disbursalItem.ai_analysis?.total_periods, frecuencia: freq, fechaInicio: disbursalForm.disbursement_date, currency: cur })
      const loanCode = `LN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
      const { error: insErr } = await supabase.from('loans').insert({
        company_id: companyId, branch_id: branchId, client_id: disbursalItem.client_id,
        application_id: disbursalItem.id, loan_code: loanCode,
        type: disbursalItem.type || 'personal', currency: cur,
        principal_amount: monto, interest_rate_monthly: tasa,
        term_months: meses, total_installments: calc.totalCuotas,
        installment_amount: calc.montoCuota, total_payable: calc.totalPagar,
        balance_principal: monto, balance_interest: calc.totalInteres, balance_total: calc.totalPagar,
        disbursed_at: disbursalForm.disbursement_date || new Date().toISOString().split('T')[0],
        disbursal_method: disbursalForm.method, disbursal_reference: disbursalForm.reference || null,
        status: 'active', created_by: user.id,
      })
      if (insErr) throw insErr
      const nuevoAi = { ...(disbursalItem.ai_analysis || {}), disbursed_at: new Date().toISOString(), disbursal_method: disbursalForm.method, disbursal_currency: cur, disbursal_reference: disbursalForm.reference || null, loan_code: loanCode }
      await supabase.from('loan_applications').update({ status: 'disbursed', ai_analysis: nuevoAi }).eq('id', disbursalItem.id)
      alert(`✅ Préstamo desembolsado.\nCódigo: ${loanCode}`)
      setShowDisbursalModal(false); setDisbursalItem(null); setTab('loans'); load()
    } catch (err) { alert('❌ ' + err.message) }
    setDisbursalSaving(false)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-hpa-slate-9">{isClient ? 'Mis Préstamos' : 'Préstamos'}</h2>
          <p className="text-xs text-hpa-slate-5 mt-0.5">
            {isClient ? 'Solicita préstamos y consulta el estado de tus solicitudes y cuotas' : 'Solicitudes y cartera de préstamos activos'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setShowBankInfo(v => !v)}
          >
            <Building2 size={14} /> {showBankInfo ? 'Ocultar Datos Bancarios' : 'Ver Datos Bancarios'}
          </button>
          <a
            href={buildLoanWhatsAppUrl({}, false)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost text-emerald-700"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={15} /> {isClient ? 'Solicitar Préstamo' : 'Nueva Solicitud'}
          </button>
        </div>
      </div>

      {showBankInfo && (
        <div className="card p-4">
          <BankTransferInfo companyId={companyId} />
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <Tabs
          tabs={[
            { id: 'applications', label: isClient ? 'Mis Solicitudes' : 'Solicitudes' },
            { id: 'loans',        label: isClient ? 'Mis Préstamos'   : 'Préstamos'   },
          ]}
          active={tab}
          onChange={(t) => { setTab(t); setPage(1); setStatus('') }}
        />

        <select
          className="select w-44"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1) }}
        >
          <option value="">Todos los estados</option>
          {tab === 'applications' ? (
            <>
              <option value="submitted">Enviada</option>
              <option value="in_review">En revisión</option>
              <option value="approved">Aprobada</option>
              <option value="disbursed">Desembolsada</option>
              <option value="rejected">Rechazada</option>
            </>
          ) : (
            <>
              <option value="active">Activo</option>
              <option value="overdue">Vencido / Mora</option>
              <option value="paid">Pagado</option>
              <option value="defaulted">Incumplido</option>
              <option value="written_off">Castigado</option>
            </>
          )}
        </select>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="table-wrapper">
          <table className="table">
            <thead>
              {tab === 'applications' ? (
                <tr>
                  <th>Solicitud</th>
                  {!isClient && <th>Cliente</th>}
                  <th>Tipo</th>
                  <th>Monto</th>
                  <th>Plazo</th>
                  <th>Estado</th>
                  <th>Pagaré</th>
                  <th className="text-right">Acciones</th>
                </tr>
              ) : (
                <tr>
                  <th>Préstamo</th>
                  {!isClient && <th>Cliente</th>}
                  <th>Principal</th>
                  <th>Cuota</th>
                  <th>Saldo Total</th>
                  <th>Estado</th>
                  <th>Desembolso</th>
                  <th className="text-right">Acciones</th>
                </tr>
              )}
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <Spinner size={20} className="mx-auto" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <Empty
                      icon={CreditCard}
                      title={tab === 'applications' ? 'Sin solicitudes' : 'Sin préstamos'}
                      desc={isClient ? 'Aún no tienes registros. Usa "Solicitar Préstamo" para comenzar.' : 'No hay registros para mostrar.'}
                    />
                  </td>
                </tr>
              ) : tab === 'applications' ? (
                items.map((app) => {
                  const ai = app.ai_analysis || {}
                  const hasSigned = !!ai.signed_pagare_url
                  const isConfirmed = !!ai.pagare_confirmed
                  return (
                    <tr key={app.id}>
                      <td className="font-mono text-xs font-semibold">{app.application_code || '—'}</td>
                      {!isClient && (
                        <td>
                          <p className="font-medium text-hpa-slate-9">
                            {app.clients?.first_name} {app.clients?.last_name}
                          </p>
                          <p className="text-xs text-hpa-slate-5">{app.clients?.client_code}</p>
                        </td>
                      )}
                      <td className="capitalize">{app.type}</td>
                      <td className="font-numeric font-semibold">
                        {fmtCurrency(app.approved_amount || app.amount_requested, app.currency)}
                      </td>
                      <td>{app.approved_term || app.term_months} m</td>
                      <td><StatusBadge status={app.status} /></td>
                      <td>
                        <div className="flex flex-col gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => generarPagare(app)}
                            className="text-left text-blue-700 hover:underline font-medium"
                          >
                            Ver / Imprimir Pagaré
                          </button>
                          {isConfirmed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <FileCheck2 size={12} /> Confirmado
                            </span>
                          ) : hasSigned ? (
                            <span className="text-amber-700 font-medium">Subido (Pendiente)</span>
                          ) : (
                            <span className="text-hpa-slate-4">Sin firmar</span>
                          )}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                          <a
                            href={buildLoanWhatsAppUrl(app, false)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost btn-sm btn-icon text-emerald-600"
                            title="WhatsApp"
                          >
                            <MessageCircle size={13} />
                          </a>
                          <label className="btn btn-ghost btn-sm cursor-pointer" title="Subir pagaré firmado">
                            <Upload size={12} />
                            <span>{uploadingPagareId === app.id ? '...' : 'Firmado'}</span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.webp"
                              className="hidden"
                              onChange={(e) => {
                                if (e.target.files?.[0]) uploadSignedPagare(app, e.target.files[0])
                              }}
                            />
                          </label>
                          {!isClient && (
                            <>
                              {hasSigned && !isConfirmed && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm text-emerald-700"
                                  onClick={() => confirmSignedPagare(app)}
                                  disabled={confirmingPagareId === app.id}
                                >
                                  {confirmingPagareId === app.id ? '...' : 'Confirmar Pagaré'}
                                </button>
                              )}
                              {['submitted', 'in_review'].includes(app.status) && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm text-emerald-700"
                                  onClick={() => openApprove(app)}
                                  title="Aprobar"
                                >
                                  <CheckSquare size={13} />
                                </button>
                              )}
                              {app.status === 'approved' && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => openDisbursal(app)}
                                >
                                  Desembolsar
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-icon"
                                onClick={() => openEdit(app)}
                                title="Editar"
                              >
                                <Edit2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                items.map((ln) => (
                  <tr key={ln.id}>
                    <td className="font-mono text-xs font-semibold">{ln.loan_code}</td>
                    {!isClient && (
                      <td>
                        <p className="font-medium text-hpa-slate-9">
                          {ln.clients?.first_name} {ln.clients?.last_name}
                        </p>
                        <p className="text-xs text-hpa-slate-5">{ln.clients?.client_code}</p>
                      </td>
                    )}
                    <td className="font-numeric">{fmtCurrency(ln.principal_amount, ln.currency)}</td>
                    <td className="font-numeric">{fmtCurrency(ln.installment_amount, ln.currency)}</td>
                    <td className="font-numeric font-semibold">{fmtCurrency(ln.balance_total, ln.currency)}</td>
                    <td><StatusBadge status={ln.status} /></td>
                    <td className="text-xs text-hpa-slate-5">{fmtDate(ln.disbursed_at || ln.created_at)}</td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={buildLoanWhatsAppUrl(ln, true)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm btn-icon text-emerald-600"
                          title="WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                        {!isClient && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-icon"
                            onClick={() => openEdit(ln)}
                            title="Editar estado"
                          >
                            <Edit2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pages={pagination.pages} total={pagination.total} limit={20} onChange={setPage} />
      </div>

      {/* Modal Nueva / Editar Solicitud */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={selected ? 'Editar Solicitud' : isClient ? 'Solicitar Préstamo' : 'Nueva Solicitud de Préstamo'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancelar</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={save}
              disabled={saving || !!analisis.error}
            >
              {saving ? <Spinner size={14} /> : selected ? 'Guardar Cambios' : 'Enviar Solicitud'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {!isClient && (
            <Field label="Cliente" required>
              <select className="select" value={form.client_id || ''} onChange={(e) => fc('client_id', e.target.value)}>
                <option value="">Seleccionar cliente...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.first_name} {c.last_name} ({c.client_code})
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="form-row">
            <Field label="Tipo de Préstamo">
              <select className="select" value={form.type || 'personal'} onChange={(e) => fc('type', e.target.value)}>
                <option value="personal">Personal</option>
                <option value="commercial">Comercial / PyME</option>
                <option value="emergency">Emergencia</option>
              </select>
            </Field>
            <Field label="Moneda">
              <select className="select" value={form.currency || 'DOP'} onChange={(e) => fc('currency', e.target.value)}>
                {Object.entries(CURRENCIES).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {meta.flag} {code} — {meta.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="form-row">
            <Field label="Monto Solicitado" required>
              <input
                type="number"
                className="input"
                value={form.amount_requested || ''}
                onChange={(e) => fc('amount_requested', e.target.value)}
              />
            </Field>
            <Field label="Ingreso Mensual Neto" required>
              <input
                type="number"
                className="input"
                value={form.monthly_income || ''}
                onChange={(e) => fc('monthly_income', e.target.value)}
              />
            </Field>
          </div>

          <div className="form-row">
            <Field label="Plazo (Meses)" required>
              <input
                type="number"
                step="0.5"
                className="input"
                value={form.term_months || 3}
                onChange={(e) => fc('term_months', e.target.value)}
              />
            </Field>
            <Field label="Frecuencia de Pago">
              <select className="select" value={form.frequency || 'monthly'} onChange={(e) => fc('frequency', e.target.value)}>
                <option value="monthly">Mensual</option>
                <option value="biweekly">Quincenal</option>
                <option value="weekly">Semanal</option>
              </select>
            </Field>
          </div>

          <div className="form-row">
            <Field label="Tasa Mensual (%)">
              <input
                type="number"
                step="0.1"
                className="input"
                value={form.rate_monthly || 10}
                onChange={(e) => fc('rate_monthly', e.target.value)}
              />
            </Field>
            <Field label="Cuotas Manuales (Opcional)">
              <input
                type="number"
                className="input"
                placeholder="Auto"
                value={form.cuotas_manual || ''}
                onChange={(e) => fc('cuotas_manual', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Propósito del Préstamo" required>
            <input
              type="text"
              className="input"
              value={form.purpose || ''}
              onChange={(e) => fc('purpose', e.target.value)}
            />
          </Field>

          <Field label="Documento de Identidad (Opcional)">
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => e.target.files?.[0] && uploadIdDoc(e.target.files[0])}
            />
            {uploading && <p className="text-xs text-hpa-slate-5 mt-1">Subiendo documento...</p>}
            {idDocUrl && <p className="text-xs text-emerald-700 mt-1">Documento cargado correctamente.</p>}
          </Field>

          {analisis.error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <ShieldAlert size={15} /> {analisis.error}
            </div>
          )}
          {analisis.warning && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
              {analisis.warning}
            </div>
          )}

          {analisis.totalCuotas > 0 && (
            <div className="p-3.5 rounded-xl bg-hpa-slate-1 border border-hpa-slate-2 space-y-2 text-xs">
              <div className="flex items-center justify-between font-semibold text-hpa-slate-9">
                <span className="inline-flex items-center gap-1.5">
                  <Calculator size={14} /> Simulación ({analisis.totalCuotas} cuotas)
                </span>
                <button
                  type="button"
                  onClick={() => setShowSchedule(s => !s)}
                  className="text-blue-700 hover:underline"
                >
                  {showSchedule ? 'Ocultar cronograma' : 'Ver cronograma'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <span className="text-hpa-slate-5 block">Cuota estimada</span>
                  <strong className="text-hpa-slate-9">{fmtCurrency(analisis.montoCuota, form.currency)}</strong>
                </div>
                <div>
                  <span className="text-hpa-slate-5 block">Interés total</span>
                  <strong className="text-hpa-slate-9">{fmtCurrency(analisis.totalInteres, form.currency)}</strong>
                </div>
                <div>
                  <span className="text-hpa-slate-5 block">Total a pagar</span>
                  <strong className="text-hpa-slate-9">{fmtCurrency(analisis.totalPagar, form.currency)}</strong>
                </div>
              </div>
              {showSchedule && (
                <div className="max-h-40 overflow-y-auto border-t pt-2 mt-2 space-y-1">
                  {analisis.cuotas.map((c) => (
                    <div key={c.num} className="flex justify-between text-[11px] text-hpa-slate-7">
                      <span>{c.label} ({c.fechaVenc})</span>
                      <span>{fmtCurrency(c.monto, form.currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Aprobar Solicitud */}
      <Modal
        open={showApproveModal}
        onClose={() => setShowApproveModal(false)}
        title={`Aprobar Solicitud ${approveItem?.application_code || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowApproveModal(false)}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={confirmApproval} disabled={approveSaving}>
              {approveSaving ? <Spinner size={14} /> : 'Confirmar Aprobación'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="form-row">
            <Field label="Monto Aprobado">
              <input
                type="number"
                className="input"
                value={approveForm.approved_amount || ''}
                onChange={(e) => afc('approved_amount', e.target.value)}
              />
            </Field>
            <Field label="Tasa Mensual (%)">
              <input
                type="number"
                step="0.1"
                className="input"
                value={approveForm.approved_rate || ''}
                onChange={(e) => afc('approved_rate', e.target.value)}
              />
            </Field>
          </div>
          <div className="form-row">
            <Field label="Plazo (Meses)">
              <input
                type="number"
                step="0.5"
                className="input"
                value={approveForm.approved_term || ''}
                onChange={(e) => afc('approved_term', e.target.value)}
              />
            </Field>
            <Field label="Frecuencia">
              <select className="select" value={approveForm.frequency || 'monthly'} onChange={(e) => afc('frequency', e.target.value)}>
                <option value="monthly">Mensual</option>
                <option value="biweekly">Quincenal</option>
                <option value="weekly">Semanal</option>
              </select>
            </Field>
          </div>
          <Field label="Condiciones / Observaciones">
            <input
              type="text"
              className="input"
              value={approveForm.conditions || ''}
              onChange={(e) => afc('conditions', e.target.value)}
            />
          </Field>
          {approveAnalisis.totalCuotas > 0 && (
            <p className="text-xs text-hpa-slate-6">
              Cuota calculada: <strong>{fmtCurrency(approveAnalisis.montoCuota, approveForm.currency)}</strong> ({approveAnalisis.totalCuotas} cuotas)
            </p>
          )}
        </div>
      </Modal>

      {/* Modal Desembolsar Préstamo */}
      <Modal
        open={showDisbursalModal}
        onClose={() => setShowDisbursalModal(false)}
        title={`Desembolsar ${disbursalItem?.application_code || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowDisbursalModal(false)}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={confirmDisbursal} disabled={disbursalSaving}>
              {disbursalSaving ? <Spinner size={14} /> : 'Confirmar Desembolso'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Método de Desembolso">
            <select className="select" value={disbursalForm.method || 'cash'} onChange={(e) => dfc('method', e.target.value)}>
              <option value="cash">Efectivo / Caja</option>
              <option value="transfer">Transferencia Bancaria</option>
              <option value="check">Cheque</option>
            </select>
          </Field>
          {disbursalForm.method === 'transfer' && (
            <Field label="Cuenta Bancaria">
              <select className="select" value={disbursalForm.bank_account_id || ''} onChange={(e) => dfc('bank_account_id', e.target.value)}>
                <option value="">Seleccionar cuenta...</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label || b.bank_name} — {b.account_number} ({b.currency})
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="form-row">
            <Field label="Fecha de Desembolso">
              <input
                type="date"
                className="input"
                value={disbursalForm.disbursement_date || ''}
                onChange={(e) => dfc('disbursement_date', e.target.value)}
              />
            </Field>
            <Field label="Referencia / Comprobante">
              <input
                type="text"
                className="input"
                value={disbursalForm.reference || ''}
                onChange={(e) => dfc('reference', e.target.value)}
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  )
}
