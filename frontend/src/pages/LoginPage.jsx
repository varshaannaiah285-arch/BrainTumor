import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Brain,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../api'
import HoloBrain3D from '../components/HoloBrain3D'

export default function LoginPage() {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [tab, setTab] = useState(searchParams.get('mode') === 'register' ? 'register' : 'login')
  const [authConfig, setAuthConfig] = useState({
    registration_mode: 'open',
    invite_required: false,
    demo_mode_enabled: true,
  })
  const [demoLoading, setDemoLoading] = useState(false)

  const handleExploreDemo = async () => {
    setError('')
    setInfoMsg('')
    setTab('login')
    setEmail('demo@neuroscan.ai')
    setPassword('NeuroScan@2026')
    setDemoLoading(true)
    try {
      await login('demo@neuroscan.ai', 'NeuroScan@2026')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message || 'Demo login unavailable.')
    } finally {
      setDemoLoading(false)
    }
  }

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [fullName, setFullName] = useState('')
  const [designation, setDesignation] = useState('Radiologist')
  const [organization, setOrganization] = useState('')
  const [inviteCode, setInviteCode] = useState('')

  const [error, setError] = useState('')
  const [infoMsg, setInfoMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true })
  }, [user, navigate])

  useEffect(() => {
    apiRequest('/api/auth/config').then(setAuthConfig).catch(() => {})
  }, [])

  const handleForgotPassword = async () => {
    setError('')
    setInfoMsg('')
    if (!email.trim()) {
      setError('Enter your work email above first to request a password reset.')
      return
    }
    try {
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      })
      setInfoMsg(res.message)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setInfoMsg('')

    if (tab === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      if (tab === 'login') {
        await login(email, password)
        if (!rememberMe) {
          // Keep session indicator clean; token cleared on logout
        }
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          medical_designation: designation,
          organization: organization || null,
          department: designation,
          invite_code: inviteCode || null,
        })
      }
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message || 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#02050f] grid lg:grid-cols-2">
      {/* Left futuristic holographic brain panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-10 bg-gradient-to-br from-[#02050f] via-[#04102b] to-[#02050f] border-r border-cyan-500/15 overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.18)_0%,transparent_65%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-85">
          <HoloBrain3D intensity={0.9} />
        </div>

        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.28)]">
              <Brain className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <div className="font-display font-bold tracking-wider text-sm text-white">
                NEUROSCAN <span className="text-cyan-400">AI</span>
              </div>
              <div className="text-[10px] tracking-widest uppercase text-cyan-300/70">
                Authorised Medical Portal
              </div>
            </div>
          </Link>
          <Link
            to="/"
            className="glass-pill rounded-full px-3.5 py-1.5 text-xs text-slate-200 hover:text-cyan-200 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </Link>
        </div>

        <div className="relative z-10 space-y-4 max-w-md">
          <h1 className="font-display text-3xl font-bold text-white leading-tight glow-text">
            Precision Brain MRI Intelligence, Protected.
          </h1>
          <p className="text-xs text-slate-300/90 leading-relaxed">
            Access patient longitudinal records, segmentation masks, calibrated tumour volume
            analytics, and side-by-side MRI comparisons through an encrypted clinical workspace.
          </p>
          <div className="glass-panel rounded-xl p-3.5 flex items-start gap-2.5 text-[11px] text-amber-200/90">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Clinical decision-support prototype. AI-assisted results must be verified by qualified
              medical professionals.
            </span>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                <Brain className="w-5 h-5 text-cyan-300" />
              </div>
              <span className="font-display font-bold text-white">
                NEUROSCAN <span className="text-cyan-400">AI</span>
              </span>
            </Link>
            <Link to="/" className="text-xs text-cyan-300 hover:underline">
              Home
            </Link>
          </div>

          <div className="glass-panel rounded-3xl p-6 sm:p-8 glow-blue space-y-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {tab === 'login' ? 'Clinician Sign In' : 'Create Medical Account'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {tab === 'login'
                  ? 'Enter your credentials to open the NeuroScan AI dashboard.'
                  : 'Register as an authorised medical professional.'}
              </p>
            </div>

            {authConfig.registration_mode !== 'closed' && (
              <div className="grid grid-cols-2 rounded-xl bg-slate-950/90 p-1 border border-cyan-500/15">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login')
                    setError('')
                    setInfoMsg('')
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-all cursor-pointer ${
                    tab === 'login'
                      ? 'bg-gradient-to-r from-sky-500 to-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" /> Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register')
                    setError('')
                    setInfoMsg('')
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-all cursor-pointer ${
                    tab === 'register'
                      ? 'bg-gradient-to-r from-sky-500 to-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" /> Register
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/35 px-3.5 py-2.5 text-xs text-cyan-200">
                {infoMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {tab === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Ananya Sharma"
                      className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Medical Designation
                      </label>
                      <input
                        type="text"
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        placeholder="Neuro-Radiologist"
                        className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Hospital / Org
                      </label>
                      <input
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="Optional"
                        className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Work Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="doctor@neurovision.org"
                    className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={tab === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                    className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 pl-10 pr-10 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                  />
                </div>
              )}

              {tab === 'register' && authConfig.invite_required && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Medical Staff Invite Code
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                  />
                </div>
              )}

              {tab === 'login' && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <label className="inline-flex items-center gap-2 text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="accent-cyan-400"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 font-bold py-2.5 text-sm shadow-[0_0_28px_rgba(34,211,238,0.3)] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {tab === 'login' ? 'Sign In Securely' : 'Create Clinician Account'}
              </button>
            </form>

            <div className="pt-3 border-t border-cyan-500/15 flex items-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Bcrypt password hashing · Signed JWT sessions · Audit logged.</span>
            </div>
          </div>

          {/* Dedicated Demo Environment Card */}
          {authConfig.demo_mode_enabled !== false && (
            <div className="rounded-2xl bg-gradient-to-br from-amber-500/10 via-slate-900/90 to-cyan-500/10 border border-amber-400/35 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-widest text-amber-300">
                  Demo Environment
                </span>
                <span className="text-[10px] font-mono text-slate-400">Isolated Synthetic Data</span>
              </div>
              <div className="text-xs text-slate-300 space-y-0.5 font-mono">
                <div>Email: <span className="text-cyan-300">demo@neuroscan.ai</span></div>
                <div>Password: <span className="text-cyan-300">NeuroScan@2026</span></div>
              </div>
              <button
                type="button"
                onClick={handleExploreDemo}
                disabled={demoLoading}
                className="w-full rounded-full bg-gradient-to-r from-amber-400 to-cyan-400 hover:from-amber-300 hover:to-cyan-300 text-slate-950 font-bold py-2.5 text-sm shadow-[0_0_24px_rgba(251,191,36,0.25)] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {demoLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                Explore Demo Dashboard
              </button>
              <p className="text-[10px] text-slate-400 leading-relaxed">
                Preloaded with 12 synthetic patients, 28 phantom MRI scans, 20 segmentations, 9 comparisons & 15 downloadable PDF reports. Separate from production records.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
