import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  GitCompareArrows,
  Loader2,
  ScanLine,
  Trash2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { apiRequest } from '../api'
import {
  AnalysisModeBadge,
  CalibrationBadge,
  PatientStatusBadge,
  ReviewStatusBadge,
} from '../components/StatusBadge'

export default function PatientDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [patient, setPatient] = useState(null)
  const [scans, setScans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [p, s] = await Promise.all([
        apiRequest(`/api/patients/${id}`),
        apiRequest(`/api/patients/${id}/scans`),
      ])
      setPatient(p)
      setScans(s)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const handleDeletePatient = async () => {
    if (!window.confirm(`Permanently delete patient ${patient.full_name} and all MRI scans?`)) {
      return
    }
    try {
      await apiRequest(`/api/patients/${id}`, { method: 'DELETE' })
      navigate('/patients')
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-400" /> Loading patient record...
      </div>
    )
  }

  if (error || !patient) {
    return (
      <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-6 text-rose-300 text-sm">
        {error || 'Patient not found.'}
      </div>
    )
  }

  const timeline = [...scans]
    .sort((a, b) => a.scan_date.localeCompare(b.scan_date))
    .map((s) => ({
      date: s.scan_date,
      area_px: s.segmented_area_px,
      volume_cm3: s.volume_cm3,
      length_mm: s.length_mm,
    }))
  const hasVolumeData = timeline.some((t) => t.volume_cm3 != null)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/patients"
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white">{patient.full_name}</h1>
              <PatientStatusBadge status={patient.status} />
            </div>
            <p className="text-xs font-mono text-indigo-300 mt-0.5">{patient.patient_code}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {scans.length >= 2 && (
            <Link
              to={`/compare?patient=${patient.id}`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200"
            >
              <GitCompareArrows className="w-4 h-4" /> Compare Scans
            </Link>
          )}
          <Link
            to={`/analyze?patient=${patient.id}`}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <ScanLine className="w-4 h-4" /> Upload New MRI
          </Link>
          <button
            onClick={handleDeletePatient}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-medium text-rose-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      {/* Patient metadata */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-2 text-sm">
          <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
            Demographics
          </div>
          <div className="text-slate-300">DOB: {patient.date_of_birth || 'Not recorded'}</div>
          <div className="text-slate-300">Sex: {patient.sex || 'Not specified'}</div>
          <div className="text-slate-300">Contact: {patient.contact_info || 'Not recorded'}</div>
        </div>
        <div className="md:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-2 text-sm">
          <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
            Clinical Summary
          </div>
          <div className="text-white font-medium">
            {patient.primary_diagnosis || 'No primary diagnosis recorded yet.'}
          </div>
          <p className="text-slate-400 text-xs leading-relaxed">
            {patient.clinical_notes || 'No clinical notes added.'}
          </p>
        </div>
      </div>

      {/* Progression Chart */}
      {timeline.length >= 2 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Longitudinal Trend ({hasVolumeData ? 'Volume cm³' : 'Segmented Area px'})
            </h2>
            {!hasVolumeData && (
              <span className="text-xs text-slate-400">
                Uncalibrated pixel trend — upload DICOM/NIfTI for calibrated volume
              </span>
            )}
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey={hasVolumeData ? 'volume_cm3' : 'area_px'}
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ fill: '#818cf8', r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Scan History Table */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-semibold text-white">MRI Scan History ({scans.length})</h2>
        </div>
        {scans.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No MRI scans uploaded for this patient yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">Scan Date</th>
                  <th className="px-5 py-3 text-left font-medium">File / Modality</th>
                  <th className="px-5 py-3 text-left font-medium">Analysis Mode</th>
                  <th className="px-5 py-3 text-left font-medium">Measurements</th>
                  <th className="px-5 py-3 text-left font-medium">Review</th>
                  <th className="px-5 py-3 text-right font-medium">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {scans.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-200">{s.scan_date}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-white truncate max-w-[200px]">
                        {s.original_filename}
                      </div>
                      <div className="text-xs text-slate-400">{s.modality}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <AnalysisModeBadge mode={s.analysis_mode} compact />
                    </td>
                    <td className="px-5 py-3.5 text-xs space-y-1">
                      <div className="text-slate-200">
                        {s.volume_cm3 != null
                          ? `${s.volume_cm3} cm³`
                          : s.area_mm2 != null
                          ? `${s.area_mm2} mm²`
                          : `${s.segmented_area_px} px`}
                      </div>
                      <CalibrationBadge
                        available={s.calibration_available}
                        source={s.calibration_source}
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      <ReviewStatusBadge status={s.review_status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/scans/${s.id}`}
                        className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                      >
                        Report →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
