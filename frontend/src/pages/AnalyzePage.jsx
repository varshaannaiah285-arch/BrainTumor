import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  GitCompareArrows,
  Loader2,
  Ruler,
  ScanLine,
  Sparkles,
} from 'lucide-react'
import { apiRequest, downloadProtectedFile } from '../api'
import { useAuth } from '../context/AuthContext'
import ScanViewer from '../components/ScanViewer'
import { AnalysisModeBadge, CalibrationBadge } from '../components/StatusBadge'

export default function AnalyzePage() {
  const [searchParams] = useSearchParams()
  const { modelStatus } = useAuth()

  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState(searchParams.get('patient') || '')
  const [scanDate, setScanDate] = useState(new Date().toISOString().slice(0, 10))
  const [modality, setModality] = useState('T1-weighted Contrast (T1c)')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState(null)

  const [useManualSpacing, setUseManualSpacing] = useState(false)
  const [spacingX, setSpacingX] = useState('')
  const [spacingY, setSpacingY] = useState('')
  const [spacingZ, setSpacingZ] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  // Demo sample MRI loader + animated processing state
  const [demoSamples, setDemoSamples] = useState([])
  const [selectedDemoId, setSelectedDemoId] = useState('')
  const [demoStage, setDemoStage] = useState('')
  const [pdfLoading, setPdfLoading] = useState(false)

  useEffect(() => {
    apiRequest('/api/demo/samples')
      .then((list) => {
        setDemoSamples(list)
        if (list.length > 0) setSelectedDemoId(String(list[0].scan_id))
      })
      .catch(() => {})
  }, [])

  const handleRunDemoAnalysis = async (scanIdOverride) => {
    const targetId = scanIdOverride || selectedDemoId
    if (!targetId) return
    setError('')
    setResult(null)
    setSubmitting(true)
    const stages = [
      'Loading synthetic 3D NIfTI MRI phantom...',
      'Extracting intracranial brain-mask ROI...',
      'Segmenting hyperintense candidate region...',
      'Calculating voxel count & calibrated volume (mm³ / cm³)...',
    ]
    try {
      for (const st of stages) {
        setDemoStage(st)
        await new Promise((r) => setTimeout(r, 380))
      }
      const data = await apiRequest(`/api/scans/${targetId}`)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setDemoStage('')
      setSubmitting(false)
    }
  }

  const handleGeneratePdf = async () => {
    if (!result) return
    setPdfLoading(true)
    try {
      const rpt = await apiRequest('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ scan_id: result.id }),
      })
      await downloadProtectedFile(`/api/reports/${rpt.id}/pdf`, `${rpt.report_code}.pdf`)
    } catch (err) {
      setError(err.message)
    } finally {
      setPdfLoading(false)
    }
  }

  useEffect(() => {
    apiRequest('/api/patients')
      .then((list) => {
        setPatients(list)
        if (!patientId && list.length === 1) {
          setPatientId(String(list[0].id))
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!patientId) {
      setError('Please select a patient record before uploading an MRI scan.')
      return
    }
    if (!file) {
      setError('Please choose an MRI image or volume file (.png, .jpg, .dcm, .nii, .nii.gz).')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('patient_id', patientId)
      fd.append('scan_date', scanDate)
      fd.append('modality', modality)
      if (notes.trim()) fd.append('notes', notes.trim())
      if (useManualSpacing && spacingX && spacingY) {
        fd.append('manual_spacing_x_mm', spacingX)
        fd.append('manual_spacing_y_mm', spacingY)
        if (spacingZ) fd.append('manual_spacing_z_mm', spacingZ)
      }
      fd.append('file', file)

      const data = await apiRequest('/api/scans/analyze', {
        method: 'POST',
        body: fd,
      })
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">AI-Based MRI Analysis & Segmentation</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Upload 2D MRI slices or 3D DICOM/NIfTI volumes to inspect candidate regions and
            measurements.
          </p>
        </div>
        {modelStatus && <AnalysisModeBadge mode={modelStatus.active_mode} />}
      </div>

      {/* Ready-to-Use Demo Sample MRI Panel */}
      {demoSamples.length > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500/10 via-[#04102b] to-cyan-500/10 border border-amber-400/35 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Select Demo MRI (Instant Hackathon Walkthrough)
            </div>
            <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-mono font-bold text-amber-300">
              DEMO RESULT – NOT A CLINICAL DIAGNOSIS
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedDemoId}
              onChange={(e) => setSelectedDemoId(e.target.value)}
              className="flex-1 min-w-[240px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            >
              {demoSamples.map((s) => (
                <option key={s.scan_id} value={s.scan_id}>
                  {s.patient_code} · {s.patient_name} — {s.scan_date} ({s.modality}, {s.volume_cm3 ?? '—'} cm³)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleRunDemoAnalysis()}
              disabled={submitting}
              className="rounded-full bg-gradient-to-r from-amber-400 to-cyan-400 hover:from-amber-300 hover:to-cyan-300 text-slate-950 font-bold px-5 py-2 text-xs cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
              Run Demo Analysis
            </button>
          </div>
          {demoStage && (
            <div className="rounded-xl bg-slate-950/90 border border-cyan-500/30 px-4 py-2.5 flex items-center gap-3 text-xs font-mono text-cyan-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{demoStage}</span>
            </div>
          )}
        </div>
      )}

      {patients.length === 0 && (
        <div className="rounded-2xl bg-indigo-500/10 border border-indigo-500/30 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-indigo-200">
            No patient records exist yet. Register a patient first to attach MRI scans and track
            history.
          </span>
          <Link
            to="/patients"
            className="rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            Add Patient
          </Link>
        </div>
      )}

      {/* Upload Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Patient *</label>
            <select
              required
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} — {p.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Scan Date *</label>
            <input
              type="date"
              required
              value={scanDate}
              onChange={(e) => setScanDate(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">MRI Sequence</label>
            <select
              value={modality}
              onChange={(e) => setModality(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            >
              <option>T1-weighted Contrast (T1c)</option>
              <option>T1-weighted</option>
              <option>T2-weighted</option>
              <option>FLAIR</option>
              <option>DWI / ADC</option>
              <option>MRI (Unspecified)</option>
            </select>
          </div>
        </div>

        {/* File Picker */}
        <label className="block rounded-2xl border-2 border-dashed border-slate-700 hover:border-indigo-500/60 bg-slate-950/60 p-8 text-center cursor-pointer transition-colors">
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.bmp,.tif,.tiff,.dcm,.nii,.nii.gz"
            className="hidden"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null)
              setError('')
            }}
          />
          <FileUp className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
          <div className="text-sm font-medium text-slate-200">
            {file ? file.name : 'Click to select a brain MRI file'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Supports PNG, JPG, BMP, TIFF, DICOM (.dcm), and NIfTI (.nii / .nii.gz). DICOM/NIfTI
            preserve real spatial calibration metadata.
          </div>
        </label>

        {/* Optional manual calibration */}
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-3">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useManualSpacing}
              onChange={(e) => setUseManualSpacing(e.target.checked)}
              className="accent-indigo-500"
            />
            <Ruler className="w-3.5 h-3.5 text-cyan-400" />
            Provide verified manual pixel/voxel spacing (overrides missing PNG/JPG metadata)
          </label>
          {useManualSpacing && (
            <div className="grid grid-cols-3 gap-3 pt-1">
              <input
                type="number"
                step="0.001"
                min="0.01"
                placeholder="Spacing X (mm)"
                value={spacingX}
                onChange={(e) => setSpacingX(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                step="0.001"
                min="0.01"
                placeholder="Spacing Y (mm)"
                value={spacingY}
                onChange={(e) => setSpacingY(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                step="0.001"
                min="0.01"
                placeholder="Slice Z (mm, opt)"
                value={spacingZ}
                onChange={(e) => setSpacingZ(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Pre-Analysis Notes (Optional)
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Symptoms, scan orientation, referral notes..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || patients.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Running Analysis...
              </>
            ) : (
              <>
                <ScanLine className="w-4 h-4" /> Analyse & Segment MRI
              </>
            )}
          </button>
        </div>
      </form>

      {/* Instant Result Inspector */}
      {result && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>
                {result.is_demo && (
                  <strong className="text-amber-300 mr-1.5">[DEMO RESULT – NOT A CLINICAL DIAGNOSIS]</strong>
                )}
                Loaded for <strong>{result.patient_name}</strong> ({result.scan_date}).
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/size-analysis"
                className="rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1"
              >
                <Ruler className="w-3.5 h-3.5" /> View Measurements
              </Link>
              <Link
                to={`/compare?patient=${result.patient_id}`}
                className="rounded-xl bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 inline-flex items-center gap-1"
              >
                <GitCompareArrows className="w-3.5 h-3.5" /> Compare MRI
              </Link>
              <button
                type="button"
                onClick={handleGeneratePdf}
                disabled={pdfLoading}
                className="rounded-xl bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/30 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <FileText className="w-3.5 h-3.5" /> {pdfLoading ? 'Creating PDF...' : 'Download PDF'}
              </button>
              <Link
                to="/dashboard"
                className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Dashboard
              </Link>
            </div>
          </div>

          <ScanViewer scan={result} />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBox
              label="Candidate Regions"
              value={result.candidate_region_count}
              sub={`${result.segmented_area_px} px segmented`}
            />
            <MetricBox
              label="Length × Width"
              value={
                result.length_mm != null && result.width_mm != null
                  ? `${result.length_mm} × ${result.width_mm} mm`
                  : 'Unavailable'
              }
              sub={
                result.bbox_px
                  ? `BBox: ${result.bbox_px.width} × ${result.bbox_px.height} px`
                  : 'No region detected'
              }
            />
            <MetricBox
              label="Height / Depth"
              value={result.height_mm != null ? `${result.height_mm} mm` : 'Unavailable'}
              sub={result.slice_count > 1 ? `${result.slice_count} volume slices` : '2D single slice'}
            />
            <MetricBox
              label="Estimated Volume"
              value={result.volume_cm3 != null ? `${result.volume_cm3} cm³` : 'Unavailable'}
              sub={
                <CalibrationBadge
                  available={result.calibration_available}
                  source={result.calibration_source}
                />
              }
            />
          </div>

          {result.measurement_warning && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3 text-xs text-amber-200/90 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{result.measurement_warning}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function MetricBox({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-1.5">
      <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">{label}</div>
      <div className="text-xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-400">{sub}</div>
    </div>
  )
}
