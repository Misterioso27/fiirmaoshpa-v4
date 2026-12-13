import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Lock, Mail, MessageCircle, Eye, EyeOff } from 'lucide-react'
import useAuthStore from '@/store/auth'
import { Spinner } from '@/components/ui'

const WHATSAPP_NUMBER = '5511945499699'

function buildLoginWhatsAppUrl(email = '') {
  const msg = `Hola FIIRMAOSHPA, necesito ayuda con mi acceso o registro en el portal${email ? ` (${email})` : ''}.`
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`
}

export default function Login() {
  const { user, login, restoreSession, loading, error } = useAuthStore()
  const navigate = useNavigate()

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
      setLocalError(err.message || 'No se pudo iniciar sesión.')
    }
  }

  const displayError = localError || error

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-hpa-slate-2">
      <div className="w-full max-w-md rounded-2xl p-6 md:p-8 shadow-2xl border bg-white space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-xl mx-auto flex items-center justify-center overflow-hidden border bg-slate-900">
            <img
              src="https://ylodmopafxauvwurfweh.supabase.co/storage/v1/object/public/documents/Logo/a0000000-0000-4000-8000-000000000001/Gemini_Generated_Image_60043y60043y6004.png"
              alt="FIIRMAOSHPA"
              className="w-full h-full object-contain p-1"
              onError={(e) => {
                e.currentTarget.style.display = 'none'
              }}
            />
          </div>
          <h1 className="text-xl font-bold text-slate-900">FIIRMAOSHPA</h1>
          <p className="text-xs text-slate-500">
            Ingresa con tu correo y contraseña para acceder a tu panel o portal de cliente
          </p>
        </div>

        {displayError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                className="input pl-9"
                placeholder="correo@ejemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contraseña
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showPass ? 'text' : 'password'}
                required
                className="input pl-9 pr-9"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Mostrar u ocultar contraseña"
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <Link to="/reset-password" className="text-blue-700 hover:underline font-medium">
              ¿Olvidaste tu contraseña?
            </Link>
            <a
              href={buildLoginWhatsAppUrl(email)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 hover:underline inline-flex items-center gap-1 font-medium"
            >
              <MessageCircle size={13} /> WhatsApp
            </a>
          </div>

          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? <Spinner size={15} /> : 'Iniciar Sesión'}
          </button>
        </form>
      </div>
    </div>
  )
}
