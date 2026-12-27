import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Brain,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  Ruler,
  ScanLine,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../api'
import { AnalysisModeBadge } from './StatusBadge'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/analyze', label: 'Tumour Detection', icon: ScanLine },
  { to: '/size-analysis', label: 'Tumour Size Analysis', icon: Ruler },
  { to: '/compare', label: 'MRI Comparison', icon: GitCompareArrows },
  { to: '/patients', label: 'Patient History', icon: Users },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/profile', label: 'Profile', icon: UserCircle },
  { to: '/system', label: 'Settings', icon: Settings },
]

export default function Layout({ children }) {
  const { user, logout, modelStatus } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  const handleResetDemo = async () => {
    if (!window.confirm('Reset all synthetic DEMO records back to the default hackathon dataset?')) {
      return
    }
    setResetting(true)
    try {
      await apiRequest('/api/demo/reset', { method: 'POST' })
      window.location.reload()
    } catch (err) {
      alert(err.message || 'Reset failed.')
    } finally {
      setResetting(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen flex bg-[#02050f] text-slate-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-30 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Glass midnight sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-64 bg-[#040a1c]/95 border-r border-cyan-500/15 backdrop-blur-xl flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-cyan-500/15 flex items-center justify-between">
          <NavLink to="/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/30 to-cyan-400/20 border border-cyan-400/40 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.25)]">
              <Brain className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <div className="font-display text-sm font-bold tracking-wider text-white">
                NEUROSCAN <span className="text-cyan-400">AI</span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                Clinical Suite
              </div>
            </div>
          </NavLink>
          <button
            className="lg:hidden text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-sky-500/20 to-cyan-400/10 text-cyan-200 border border-cyan-400/35 shadow-[0_0_18px_rgba(34,211,238,0.12)]'
                    : 'text-slate-400 hover:bg-cyan-500/5 hover:text-slate-100 border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-cyan-500/15 space-y-3">
          {modelStatus && (
            <div className="rounded-xl bg-slate-950/80 border border-cyan-500/15 p-3 space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                Engine Mode
              </div>
              <AnalysisModeBadge mode={modelStatus.active_mode} compact />
            </div>
          )}

          <NavLink
            to="/profile"
            className="flex items-center gap-3 px-1.5 py-1 rounded-xl hover:bg-cyan-500/5 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-xs font-bold text-cyan-200 shrink-0">
              {(user?.full_name || 'DR')
                .split(' ')
                .slice(0, 2)
                .map((p) => p[0])
                .join('')
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{user?.full_name}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {user?.medical_designation || user?.department || user?.role}
              </div>
            </div>
          </NavLink>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-300 py-2 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>

          {user?.is_demo && (
            <button
              onClick={handleResetDemo}
              disabled={resetting}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 py-2 text-[11px] font-medium text-amber-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
              {resetting ? 'Resetting Demo...' : 'Reset Demo Data'}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[radial-gradient(ellipse_at_top_right,rgba(14,165,233,0.08)_0%,transparent_55%)]">
        <header className="no-print h-16 border-b border-cyan-500/15 bg-[#02050f]/80 backdrop-blur-xl sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-cyan-200/90 bg-cyan-500/10 border border-cyan-400/25 rounded-full px-3 py-1">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              JWT PROTECTED · CLINICAL WORKSPACE
            </div>
            {user?.is_demo && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/45 px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                DEMO
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-500/25 rounded-full px-3 py-1">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            <span className="truncate">Decision Support Only — Not a Medical Diagnosis</span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>

        <footer className="no-print border-t border-cyan-500/10 px-6 py-4 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>
            NeuroScan AI · All AI-assisted segmentation & measurements require review by a qualified
            radiologist.
          </span>
          <NavLink to="/" className="text-cyan-400/80 hover:text-cyan-300">
            Landing Page ↗
          </NavLink>
        </footer>
      </div>
    </div>
  )
}
