import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Lock, Mail, MessageCircle, Eye, EyeOff, UserPlus, LogIn } from 'lucide-react'
import useAuthStore from '@/store/auth'
import { supabase } from '@/lib/supabase'
import { Spinner } from '@/components/ui'

const WHATSAPP_NUMBER = '5511945499699'
const LOGO_SRC = '/logo-fiirmaoshpa.png'
const DEFAULT_COMPANY_ID = 'a0000000-0000-4000-8000-000000000001'

const ACCOUNT_OPTIONS = [
  { value: 'client', label: 'Cliente / Portal de Cliente' },
  { value: 'investor', label: 'Inversionista' },
  { value: 'advertiser', label: 'Anunciante / Publicidad' },
  { value: 'employee', label: 'Empleado / Operativo' },
  { value: 'other', label: 'Otro (requiere autorización del administrador)' },
]

function buildLoginWhatsAppUrl(email, mode, accountType) {
  const msg =
    mode === 'register'
      ? `Hola FIIRMAOSHPA, solicito activación/autorización de cuenta (${accountType}) para: ${email || 'nuevo correo'}.`
      : email
        ? `Hola FIIRMAOSHPA, solicito asistencia de acceso para la cuenta: ${email}.`
        : 'Hola FIIRMAOSHPA, solicito asistencia para ingresar o activar mi cuenta en la plataforma.'
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Login() {
  const navigate = useNavigate()
  const { user, loading, error, login, restoreSession } = useAuthStore()

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [accountType, setAccountType] = useState('client')
  const [otherDetail, setOtherDetail] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [localError, setLocalError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)

  useEffect(() => {
    restoreSession()
  }, [restoreSession])

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true })
    }
  }, [user, navigate])

  async function handleLoginSubmit(e) {
    e.preventDefault()
    setLocalError('')
    setNotice('')

    if (!email.trim() || !password) {
      setLocalError('Ingresa tu correo electrónico y contraseña.')
      return
    }

    try {
      await login(email.trim(), password)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setLocalError(err?.message || 'No se pudo iniciar sesión.')
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault()
    setLocalError('')
    setNotice('')

    if (!fullName.trim() || !email.trim() || !password) {
      setLocalError('Completa nombre, correo electrónico y contraseña.')
      return
    }
    if (accountType === 'other' && !otherDetail.trim()) {
      setLocalError('Especifica qué perfil o necesidad solicitas en la opción "Otro".')
      return
    }

    setSubmitting(true)
    try {
      const normalizedEmail = email.trim().toLowerCase()
      const requestedRole = accountType === 'other' ? 'other_pending' : accountType
      const approvalStatus = 'pending_admin_approval'

      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: phone.trim() || null,
            requested_account_type: accountType,
            other_detail: accountType === 'other' ? otherDetail.trim() : null,
            approval_status: approvalStatus,
          },
        },
      })

      if (signUpErr) throw signUpErr

      // Registrar solicitud para autorización del administrador (no falla el registro si RLS bloquea)
      const { error: reqErr } = await supabase.from('account_requests').insert({
        company_id: DEFAULT_COMPANY_ID,
        auth_user_id: data?.user?.id || null,
        full_name: fullName.trim(),
        email: normalizedEmail,
        phone: phone.trim() || null,
        account_type: accountType,
        requested_role: requestedRole,
        notes: accountType === 'other' ? otherDetail.trim() : null,
        status: approvalStatus,
      })

      if (reqErr) {
        console.warn('Solicitud de cuenta pendiente de tabla account_requests:', reqErr.message)
      }

      setNotice(
        accountType === 'other'
          ? 'Solicitud enviada con opción "Otro". Una vez que el administrador autorice tu cuenta, podrás acceder a préstamos, inversiones, anuncios y módulos habilitados.'
          : 'Cuenta registrada. Queda pendiente de autorización/confirmación del administrador para habilitar el acceso completo.'
      )
      setMode('login')
      setPassword('')
    } catch (err) {
      setLocalError(err?.message || 'No se pudo completar el registro.')
    } finally {
      setSubmitting(false)
    }
  }

  const isBusy = loading || submitting

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        backgroundColor: '#080808',
        backgroundImage:
          'radial-gradient(ellipse 65% 35% at 50% 0%, rgba(201, 168, 76, 0.08) 0%, rgba(8, 8, 8, 0) 70%)',
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl space-y-5"
        style={{
          border: '1px solid rgba(201, 168, 76, 0.35)',
        }}
      >
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center mx-auto">
            {!logoFailed ? (
              <img
                src={LOGO_SRC}
                alt="FINANCIERA E INVERSIONES IRMAOS HPA SRL."
                onError={() => setLogoFailed(true)}
                className="max-h-24 w-auto object-contain rounded-xl"
              />
            ) : (
              <div
                className="inline-flex items-center justify-center w-16 h-16 rounded-2xl font-black text-lg tracking-wider shadow-md"
                style={{
                  background: '#080808',
                  color: '#C9A84C',
                  border: '1.5px solid #C9A84C',
                }}
              >
                HPA
              </div>
            )}
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">FIIRMAOSHPA</h1>
          <p className="text-xs text-slate-500">
            {mode === 'login'
              ? 'Ingresa con tu correo y contraseña para acceder a tu panel o portal de cliente'
              : 'Crea tu cuenta y selecciona tu perfil (incluye "Otro" sujeto a autorización del admin)'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setLocalError('')
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'login' ? 'bg-[#080808] text-[#D4AF6A] shadow-sm' : 'text-slate-600'
            }`}
          >
            <LogIn size={13} /> Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register')
              setLocalError('')
              setNotice('')
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'register' ? 'bg-[#080808] text-[#D4AF6A] shadow-sm' : 'text-slate-600'
            }`}
          >
            <UserPlus size={13} /> Crear Cuenta
          </button>
        </div>

        <form
          onSubmit={mode === 'login' ? handleLoginSubmit : handleRegisterSubmit}
          className="space-y-3.5"
        >
          {mode === 'register' && (
            <>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Nombre completo
                </label>
                <input
                  type="text"
                  className="input bg-white text-slate-900"
                  placeholder="Nombre y apellido"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="tel"
                    className="input bg-white text-slate-900"
                    placeholder="+55 11 99999-9999"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Tipo de cuenta
                  </label>
                  <select
                    className="select bg-white text-slate-900"
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                  >
                    {ACCOUNT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {accountType === 'other' && (
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Detalle para autorización ("Otro")
                  </label>
                  <input
                    type="text"
                    className="input bg-white text-slate-900"
                    placeholder="Ej. Acceso a préstamos, inversiones o anuncios"
                    value={otherDetail}
                    onChange={(e) => setOtherDetail(e.target.value)}
                  />
                </div>
              )}
            </>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="email"
                autoComplete="email"
                className="input pl-9 bg-white text-slate-900"
                placeholder="correo@ejemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Contraseña
            </label>
            <div className="relative">
              <Lock
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="input pl-9 pr-9 bg-white text-slate-900"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                aria-label="Mostrar o ocultar contraseña"
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-0.5">
            {mode === 'login' ? (
              <Link
                to="/reset-password"
                className="font-medium hover:underline"
                style={{ color: '#9C7B2E' }}
              >
                ¿Olvidaste tu contraseña?
              </Link>
            ) : (
              <span className="text-slate-500">Pendiente de aprobación admin</span>
            )}

            <a
              href={buildLoginWhatsAppUrl(email, mode, accountType)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
            >
              <MessageCircle size={13} /> WhatsApp
            </a>
          </div>

          {notice && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs">
              {notice}
            </div>
          )}

          {(localError || error) && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {localError || error}
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="w-full py-2.5 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            style={{
              background: 'linear-gradient(135deg, #9C7B2E 0%, #C9A84C 60%, #D4AF6A 100%)',
              color: '#080808',
            }}
          >
            {isBusy ? (
              <Spinner size={16} />
            ) : mode === 'login' ? (
              'Iniciar Sesión'
            ) : (
              'Crear Cuenta'
            )}
          </button>

          <div className="text-center pt-1">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('register')
                  setLocalError('')
                  setNotice('')
                }}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: '#9C7B2E' }}
              >
                ¿No tienes cuenta? Crear cuenta
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setLocalError('')
                }}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: '#9C7B2E' }}
              >
                ¿Ya tienes cuenta? Iniciar sesión
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
