import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Lock, Mail, MessageCircle, Eye, EyeOff } from 'lucide-react'
import useAuthStore from '@/store/auth'
import { Spinner } from '@/components/ui'

const WHATSAPP_NUMBER = '5511945499699'

function buildLoginWhatsAppUrl(email) {
  const msg = email
    ? `Hola FIIRMAOSHPA, solicito asistencia de acceso o registro para la cuenta: ${email}.`
    : 'Hola FIIRMAOSHPA, solicito asistencia para ingresar o activar mi cuenta en la plataforma.'
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Login() {
  const navigate = useNavigate()
  const { user, loading, error, login, restoreSession } = useAuthStore()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    restoreSession()
  }, [restoreSession])

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true })
    }
  }, [user, navigate])

  async function handleSubmit(e) {
    e.preventDefault()
    setLocalError('')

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

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        background:
          'radial-gradient(circle at top, rgba(201, 168, 76, 0.14) 0%, #0D0D0D 48%, #080808 100%)',
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl space-y-6"
        style={{
          border: '1px solid rgba(201, 168, 76, 0.35)',
        }}
      >
        <div className="text-center space-y-2">
          <div
            className="inline-flex items-center justify-center w-14 h-14 rounded-2xl font-black text-lg tracking-wider mx-auto shadow-md"
            style={{
              background: '#0D0D0D',
              color: '#C9A84C',
              border: '1.5px solid #C9A84C',
            }}
          >
            HPA
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">FIIRMAOSHPA</h1>
          <p className="text-xs text-slate-500">
            Ingresa con tu correo y contraseña para acceder a tu panel o portal de cliente
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
                autoComplete="current-password"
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
            <Link
              to="/reset-password"
              className="font-medium hover:underline"
              style={{ color: '#9C7B2E' }}
            >
              ¿Olvidaste tu contraseña?
            </Link>

            <a
              href={buildLoginWhatsAppUrl(email)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
            >
              <MessageCircle size={13} /> WhatsApp
            </a>
          </div>

          {(localError || error) && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {localError || error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            style={{
              background: 'linear-gradient(135deg, #9C7B2E 0%, #C9A84C 60%, #D4AF6A 100%)',
              color: '#080808',
            }}
          >
            {loading ? <Spinner size={16} /> : 'Iniciar Sesión'}
          </button>
        </form>
      </div>
    </div>
  )
}
