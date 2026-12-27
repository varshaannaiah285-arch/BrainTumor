import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileDown,
  Loader2,
  Printer,
  Trash2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { apiRequest, downloadProtectedFile } from '../api'
import ScanViewer from '../components/ScanViewer'
import {
  AnalysisModeBadge,
  CalibrationBadge,
  ReviewStatusBadge,
} from '../components/StatusBadge'

export default function ScanDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [scan, setScan] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [reviewStatus, setReviewStatus] = useState('pending_review')
  const [clinicianNotes, setClinicianNotes] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRequest(`/api/scans/${id}`)
      setScan(data)
      setReviewStatus(data.review_status)
      setClinicianNotes(data.clinician_notes || '')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const handleSaveReview = async (e) => {
    e.preventDefault()
    setSavingReview(true)
    setSavedMsg('')
    try {
      const updated = await apiRequest(`/api/scans/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          review_status: reviewStatus,
          clinician_notes: clinicianNotes,
        }),
      })
      setScan(updated)
      setSavedMsg('Clinician review saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingReview(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Delete this MRI scan and its stored analysis assets?')) return
    try {
      await apiRequest(`/api/scans/${id}`, { method: 'DELETE' })
      navigate(`/patients/${scan.patient_id}`)
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-400" /> Loading scan report...
      </div>
    )
  }

  if (error || !scan) {
    return (
      <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-6 text-rose-300 text-sm">
        {error || 'Scan not found.'}
      </div>
    )
  }

  const dimChartData = [
    scan.length_mm != null && { name: 'Length (mm)', value: scan.length_mm },
    scan.width_mm != null && { name: 'Width (mm)', value: scan.width_mm },
    scan.height_mm != null && { name: 'Height (mm)', value: scan.height_mm },
  ].filter(Boolean)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to={`/patients/${scan.patient_id}`}
            className="no-print p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white print-text-dark">
                MRI Analysis Report
              </h1>
              <ReviewStatusBadge status={scan.review_status} />
              <AnalysisModeBadge mode={scan.analysis_mode} compact />
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Patient:{' '}
              <Link
                to={`/patients/${scan.patient_id}`}
                className="text-indigo-300 hover:underline font-medium"
              >
                {scan.patient_name} ({scan.patient_code})
              </Link>{' '}
              · Scan Date: {scan.scan_date} · {scan.modality}
            </p>
          </div>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            onClick={async () => {
              const rpt = await apiRequest('/api/reports/generate', {
                method: 'POST',
                body: JSON.stringify({ scan_id: scan.id }),
              })
              await downloadProtectedFile(`/api/reports/${rpt.id}/pdf`, `${rpt.report_code}.pdf`)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" /> Download PDF
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-medium text-rose-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      {/* Warning banner if prototype or uncalibrated */}
      {(scan.analysis_mode !== 'model_backed' || scan.measurement_warning) && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-1.5 text-xs text-amber-200/90 print-card">
          <div className="flex items-center gap-2 font-semibold text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Analysis & Calibration Notices
          </div>
          {scan.analysis_mode !== 'model_backed' && (
            <p>
              <strong>Prototype Mode:</strong> Trained PyTorch classification weights were not
              available at analysis time. Candidate regions were generated using classical
              adaptive intensity & morphological segmentation — not a validated deep learning
              tumour model.
            </p>
          )}
          {scan.measurement_warning && <p>{scan.measurement_warning}</p>}
        </div>
      )}

      {/* Interactive Viewer */}
      <ScanViewer scan={scan} />

      {/* Measurements & Classifier Output */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 print-card">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white print-text-dark">
              Tumour Size & Volume Metrics
            </h2>
            <CalibrationBadge
              available={scan.calibration_available}
              source={scan.calibration_source}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <StatItem
              label="Length (Longest Axis)"
              value={scan.length_mm != null ? `${scan.length_mm} mm` : 'Unavailable'}
            />
            <StatItem
              label="Width (Perpendicular)"
              value={scan.width_mm != null ? `${scan.width_mm} mm` : 'Unavailable'}
            />
            <StatItem
              label="Height (Z-axis)"
              value={scan.height_mm != null ? `${scan.height_mm} mm` : 'Unavailable'}
            />
            <StatItem
              label="Estimated Volume"
              value={scan.volume_cm3 != null ? `${scan.volume_cm3} cm³` : 'Unavailable'}
            />
            <StatItem
              label="Segmented Area"
              value={
                scan.area_mm2 != null
                  ? `${scan.area_mm2} mm² (${scan.segmented_area_px} px)`
                  : `${scan.segmented_area_px} px`
              }
            />
            <StatItem
              label="Spacing (X / Y / Z)"
              value={
                scan.spacing_x_mm
                  ? `${scan.spacing_x_mm} / ${scan.spacing_y_mm} / ${scan.spacing_z_mm ?? '—'} mm`
                  : 'Not available'
              }
            />
          </div>

          {dimChartData.length > 0 && (
            <div className="h-44 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dimChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                    }}
                  />
                  <Bar dataKey="value" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 print-card">
          <h2 className="text-base font-semibold text-white print-text-dark">
            Classification & Metadata
          </h2>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">MRI Verification Check</span>
              <span className="text-slate-200 font-medium capitalize">
                {scan.mri_verification_status.replaceAll('_', ' ')}
                {scan.mri_verification_confidence != null
                  ? ` (${scan.mri_verification_confidence}%)`
                  : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Model Prediction</span>
              <span className="text-slate-200 font-medium">
                {scan.predicted_class
                  ? `${scan.predicted_class.replaceAll('_', ' ')} (${scan.prediction_confidence}%)`
                  : 'N/A — trained classifier checkpoint missing'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Original File</span>
              <span className="text-slate-300 font-mono text-xs truncate max-w-[240px]">
                {scan.original_filename}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Uploaded By</span>
              <span className="text-slate-300">{scan.uploaded_by_name || 'Clinician'}</span>
            </div>
          </div>

          {scan.class_probabilities && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Class Probabilities
              </div>
              {Object.entries(scan.class_probabilities).map(([cls, pct]) => (
                <div key={cls} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="capitalize text-slate-300">{cls.replaceAll('_', ' ')}</span>
                    <span className="font-mono text-slate-200">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500"
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {scan.dicom_metadata && Object.keys(scan.dicom_metadata).length > 0 && (
            <div className="pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Image Metadata
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs font-mono text-slate-300 space-y-1 max-h-36 overflow-y-auto">
                {Object.entries(scan.dicom_metadata).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-slate-500">{k}:</span>
                    <span className="text-right break-all">{JSON.stringify(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Clinician Review Form */}
      <form
        onSubmit={handleSaveReview}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 print-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white print-text-dark">
            Clinician Review & Sign-Off
          </h2>
          {scan.reviewed_by_name && (
            <span className="text-xs text-slate-400">
              Last updated by {scan.reviewed_by_name}{' '}
              {scan.reviewed_at ? `on ${new Date(scan.reviewed_at).toLocaleString()}` : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Review Status</label>
            <select
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="pending_review">Pending Review</option>
              <option value="reviewed">Reviewed & Verified</option>
              <option value="flagged">Flagged for Follow-Up</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Radiologist / Clinician Notes
            </label>
            <textarea
              rows={2}
              value={clinicianNotes}
              onChange={(e) => setClinicianNotes(e.target.value)}
              placeholder="Document clinical impression, corrections to candidate boundaries, and recommended follow-up..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="no-print flex items-center justify-between gap-3">
          <div>
            {savedMsg && (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4" /> {savedMsg}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={savingReview}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            {savingReview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Clinician Review
          </button>
        </div>
      </form>
    </div>
  )
}

function StatItem({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="text-sm font-semibold text-white print-text-dark mt-0.5">{value}</div>
    </div>
  )
}
