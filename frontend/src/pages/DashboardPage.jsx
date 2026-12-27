import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  FileText,
  GitCompareArrows,
  Loader2,
  Ruler,
  ScanLine,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiRequest } from '../api'
import { useAuth } from '../context/AuthContext'
import {
  AnalysisModeBadge,
  CalibrationBadge,
  PatientStatusBadge,
  ReviewStatusBadge,
} from '../components/StatusBadge'

export default function DashboardPage() {
  const { user } = useAuth()
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest('/api/dashboard/stats')
      .then(setStats)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-cyan-200 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
        Loading NeuroScan AI overview...
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-6 text-rose-300 text-sm">
        Failed to load dashboard: {error}
      </div>
    )
  }

  const ms = stats.model_status
  const hasVolumePoints = (stats.volume_series || []).some((v) => v.volume_cm3 != null)

  return (
    <div className="space-y-6">
      {/* Futuristic Hero Header Card with subtle MRI visual */}
      <div className="relative rounded-3xl overflow-hidden glass-panel border border-cyan-500/20 p-6 sm:p-8 glow-blue">
        <img
          src="/images/mri-story.jpg"
          alt="Holographic brain MRI visual"
          className="pointer-events-none hidden md:block absolute right-0 top-0 h-full w-1/2 object-cover opacity-35 [mask-image:linear-gradient(to_left,black_40%,transparent_100%)]"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-cyan-300">
              Welcome back · {user?.medical_designation || user?.department || 'Authorised Clinician'}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
              Hello, <span className="text-cyan-300">{user?.full_name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
              Review patient MRI analyses, inspect 3D segmented geometries, monitor longitudinal
              volume trends, and sign off clinical reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/compare"
              className="inline-flex items-center gap-2 glass-pill rounded-full px-4 py-2.5 text-xs font-medium text-cyan-100 hover:border-cyan-400/50 transition-colors"
            >
              <GitCompareArrows className="w-4 h-4 text-cyan-300" /> Quick Compare MRI
            </Link>
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.35)] transition-all"
            >
              <ScanLine className="w-4 h-4" /> Quick Upload MRI
            </Link>
          </div>
        </div>
      </div>

      {/* Honest Demo Data / Model Mode Banner */}
      {stats.is_demo_mode ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-amber-200">
                DEMO DATA — Isolated Synthetic Hackathon Dataset Active
              </div>
              <p className="text-xs text-amber-200/80 max-w-3xl leading-relaxed">
                All displayed patients, 3D NIfTI phantoms, voxel-derived measurements, comparisons,
                and PDF reports are synthetic demonstration records derived live from the database —
                not real patient records or clinical diagnoses.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-[10px] font-mono font-bold text-amber-300 uppercase">
            DEMO ENVIRONMENT
          </span>
        </div>
      ) : (
        ms &&
        ms.active_mode !== 'model_backed' && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-amber-200">
                  DEMO / Prototype Mode — Trained PyTorch Checkpoints Not Loaded
                </div>
                <p className="text-xs text-amber-200/80 max-w-3xl leading-relaxed">
                  {ms.note}
                </p>
              </div>
            </div>
            <Link
              to="/system"
              className="text-xs font-medium text-amber-300 hover:text-amber-200 underline shrink-0"
            >
              Engine Settings
            </Link>
          </div>
        )
      )}

      {/* KPI Cards — all 5 core stats derived directly from database */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Total Patients"
          value={stats.total_patients}
          icon={Users}
          sub={stats.is_demo_mode ? 'Synthetic demo records' : 'Registered records'}
        />
        <KpiCard
          label="MRI Scans Analysed"
          value={stats.total_scans}
          icon={ScanLine}
          sub={`${stats.calibrated_scans} calibrated volumes`}
        />
        <KpiCard
          label="Segmentations"
          value={stats.segmentation_analyses_count}
          icon={Ruler}
          sub="With extracted masks"
        />
        <KpiCard
          label="MRI Comparisons"
          value={stats.saved_comparisons_count}
          icon={GitCompareArrows}
          sub="Saved longitudinal pairs"
        />
        <KpiCard
          label="Reports Generated"
          value={stats.reports_generated_count}
          icon={FileText}
          sub="Downloadable PDF reports"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">
              MRI Analysis Activity
            </h2>
            <span className="text-[11px] font-mono text-cyan-300/80">By Scan Date</span>
          </div>
          {stats.activity_series?.length > 0 ? (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.activity_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0f294a" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#040a1c',
                      borderColor: '#0e7490',
                      borderRadius: '0.75rem',
                    }}
                  />
                  <Bar dataKey="scans" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
              No scan activity yet — upload an MRI to populate analytics.
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">
              {hasVolumePoints
                ? 'Recorded Tumour Volume (cm³)'
                : 'Segmented Candidate Area (px)'}
            </h2>
            <span className="text-[11px] font-mono text-sky-300/80">
              {hasVolumePoints ? 'Calibrated' : 'Uncalibrated px'}
            </span>
          </div>
          {stats.volume_series?.length > 0 ? (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.volume_series}>
                  <defs>
                    <linearGradient id="cyanArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0f294a" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#040a1c',
                      borderColor: '#0284c7',
                      borderRadius: '0.75rem',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={hasVolumePoints ? 'volume_cm3' : 'area_px'}
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#cyanArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
              Historical volume measurements appear here as scans are analysed.
            </div>
          )}
        </div>
      </div>

      {/* Main grid: recent analyses + recent patients */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-cyan-500/15 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">Recent Analysis Activity</h2>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              <FileText className="w-3.5 h-3.5" /> View Reports
            </Link>
          </div>
          {stats.recent_scans.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <ScanLine className="w-10 h-10 text-slate-600 mx-auto" />
              <div className="text-sm font-medium text-slate-300">No MRI scans analysed yet</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Register a patient and upload a brain MRI (.dcm, .nii/.nii.gz, .png, .jpg) to run
                segmentation and volumetric geometry analysis.
              </p>
              <Link
                to="/analyze"
                className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 px-4 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
              >
                Open Tumour Detection <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-950/60 text-[11px] font-mono uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Patient / Date</th>
                    <th className="px-4 py-3 text-left font-medium">Engine</th>
                    <th className="px-4 py-3 text-left font-medium">Measurements</th>
                    <th className="px-4 py-3 text-left font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {stats.recent_scans.map((scan) => (
                    <tr key={scan.id} className="hover:bg-cyan-500/5 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">{scan.patient_name}</div>
                        <div className="text-xs text-slate-400">
                          {scan.scan_date} · {scan.modality}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <AnalysisModeBadge mode={scan.analysis_mode} compact />
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs text-slate-200">
                          {scan.volume_cm3 != null
                            ? `${scan.volume_cm3} cm³`
                            : `${scan.segmented_area_px} px`}
                        </div>
                        <div className="mt-1">
                          <CalibrationBadge
                            available={scan.calibration_available}
                            source={scan.calibration_source}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <ReviewStatusBadge status={scan.review_status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/scans/${scan.id}`}
                          className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                        >
                          Inspect →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-cyan-500/15 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">Recent Patients</h2>
            <Link to="/patients" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
              View All
            </Link>
          </div>
          {stats.recent_patients.length === 0 ? (
            <div className="p-8 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
              <Users className="w-9 h-9 text-slate-600" />
              <div className="text-sm text-slate-300">No patients registered</div>
              <Link to="/patients" className="text-xs text-cyan-400 hover:underline">
                Register first patient
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {stats.recent_patients.map((p) => (
                <Link
                  key={p.id}
                  to={`/patients/${p.id}`}
                  className="block px-5 py-3.5 hover:bg-cyan-500/5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white truncate">{p.full_name}</span>
                    <PatientStatusBadge status={p.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mt-1">
                    <span className="font-mono text-cyan-300/80">{p.patient_code}</span>
                    <span>{p.scan_count} scan(s)</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <div className="mt-auto p-4 border-t border-cyan-500/15 bg-slate-950/50">
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              <span className="truncate">{ms?.mode_label || 'System Ready'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function KpiCard({ label, value, icon: Icon, sub }) {
  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3 hover:border-cyan-400/35 transition-colors">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center text-cyan-300">
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="font-display text-3xl font-bold text-white tracking-tight">{value}</div>
      <div className="text-xs text-slate-500">{sub}</div>
    </div>
  )
}
