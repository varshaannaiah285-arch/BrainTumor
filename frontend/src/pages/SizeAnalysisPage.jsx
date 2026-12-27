import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Box, CheckCircle2, FileDown, Loader2, Ruler, Save, ScanLine } from 'lucide-react'
import { apiRequest, downloadProtectedFile } from '../api'
import { ProtectedScanImage } from '../components/ScanViewer'
import TumourViewer3D from '../components/TumourViewer3D'
import { AnalysisModeBadge, CalibrationBadge } from '../components/StatusBadge'

export default function SizeAnalysisPage() {
  const [scans, setScans] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [scan, setScan] = useState(null)
  const [geometry, setGeometry] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [exporting, setExporting] = useState(false)

  const handleExportPdf = async () => {
    if (!scan) return
    setExporting(true)
    setSavedMsg('')
    try {
      const rpt = await apiRequest('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ scan_id: scan.id }),
      })
      await downloadProtectedFile(`/api/reports/${rpt.id}/pdf`, `${rpt.report_code}.pdf`)
      setSavedMsg(`PDF Report ${rpt.report_code} generated & downloaded.`)
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    apiRequest('/api/scans')
      .then((list) => {
        setScans(list)
        if (list.length > 0) setSelectedId(String(list[0].id))
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!selectedId) {
      setScan(null)
      setGeometry(null)
      return
    }
    setLoadingDetail(true)
    setSavedMsg('')
    Promise.all([
      apiRequest(`/api/scans/${selectedId}`),
      apiRequest(`/api/scans/${selectedId}/geometry3d`),
    ])
      .then(([s, g]) => {
        setScan(s)
        setGeometry(g)
        setNote(s.clinician_notes || '')
      })
      .finally(() => setLoadingDetail(false))
  }, [selectedId])

  const handleSaveAnalysis = async () => {
    if (!scan) return
    setSaving(true)
    setSavedMsg('')
    try {
      const updated = await apiRequest(`/api/scans/${scan.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          review_status: scan.review_status === 'pending_review' ? 'reviewed' : scan.review_status,
          clinician_notes: note,
        }),
      })
      setScan(updated)
      setSavedMsg('Size analysis saved to patient record.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-cyan-200">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-400" /> Loading tumour size workspace...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Tumour Size & 3D Volume Analysis</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Calculates physical dimensions and volume from actual segmented voxel count and image spacing.
          </p>
        </div>
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-2 text-xs font-bold text-slate-950"
        >
          <ScanLine className="w-4 h-4" /> New Tumour Detection
        </Link>
      </div>

      {scans.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-3">
          <Ruler className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-white">No segmented MRI scans available yet</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Upload and analyse an MRI scan in Tumour Detection first. Its segmentation mask and
            spatial spacing metadata will appear here automatically.
          </p>
          <Link
            to="/analyze"
            className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-5 py-2 text-xs font-semibold text-cyan-200"
          >
            Go to Tumour Detection
          </Link>
        </div>
      ) : (
        <>
          <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[260px]">
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Select Analysed MRI Scan
              </label>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.patient_code} · {s.patient_name} — {s.scan_date} ({s.original_filename})
                  </option>
                ))}
              </select>
            </div>
            {scan && (
              <div className="flex flex-wrap items-center gap-2 pt-4">
                <AnalysisModeBadge mode={scan.analysis_mode} compact />
                <CalibrationBadge
                  available={scan.calibration_available}
                  source={scan.calibration_source}
                />
              </div>
            )}
          </div>

          {loadingDetail || !scan ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-400" /> Computing 3D geometry...
            </div>
          ) : (
            <div className="space-y-6">
              {!scan.calibration_available && (
                <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 flex items-start gap-3 text-xs text-amber-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Physical calibration unavailable:</strong> This image has no DICOM/NIfTI
                    voxel spacing metadata. Calibrated mm and cm³ measurements cannot be reliably
                    computed; only raw pixel/voxel counts are reported below.
                  </span>
                </div>
              )}

              {/* Metrics strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <Metric label="Tumour Length" value={scan.length_mm != null ? `${scan.length_mm} mm` : '—'} sub={scan.bbox_px ? `${Math.max(scan.bbox_px.width, scan.bbox_px.height)} px` : 'N/A'} />
                <Metric label="Tumour Width" value={scan.width_mm != null ? `${scan.width_mm} mm` : '—'} sub={scan.bbox_px ? `${Math.min(scan.bbox_px.width, scan.bbox_px.height)} px` : 'N/A'} />
                <Metric label="Tumour Height" value={scan.height_mm != null ? `${scan.height_mm} mm` : '—'} sub={scan.slice_count > 1 ? `${scan.slice_count} slices` : '2D slice'} />
                <Metric label="Segmented Volume" value={scan.volume_cm3 != null ? `${scan.volume_cm3} cm³` : 'Unavailable'} sub={scan.volume_cm3 != null ? `${(scan.volume_cm3 * 1000).toFixed(1)} mm³` : 'Needs Z spacing'} />
                <Metric label="Segmented Voxels" value={(scan.segmented_voxels ?? scan.segmented_area_px).toLocaleString()} sub={`${scan.candidate_region_count} region(s)`} />
              </div>

              {/* Formula breakdown */}
              <div className="glass-panel rounded-2xl px-5 py-3.5 text-xs font-mono text-cyan-200/90 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Volume = Voxels × Spacing X × Spacing Y × Spacing Z
                </span>
                <span className="text-slate-400">
                  {scan.calibration_available && scan.spacing_z_mm
                    ? `${(scan.segmented_voxels ?? scan.segmented_area_px).toLocaleString()} × ${scan.spacing_x_mm} × ${scan.spacing_y_mm} × ${scan.spacing_z_mm} mm³ = ${scan.volume_cm3} cm³`
                    : 'Calibrated spacing (X, Y, Z) unavailable'}
                </span>
              </div>

              {/* Segmented MRI + 3D Three.js Viewer */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="glass-panel rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Segmented MRI Overlay</span>
                    <span className="font-mono text-cyan-300">{scan.scan_date}</span>
                  </div>
                  <div className="aspect-square rounded-xl bg-black border border-cyan-500/15 overflow-hidden">
                    <ProtectedScanImage
                      scanId={scan.id}
                      kind="overlay"
                      alt="Segmented MRI"
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <Box className="w-4 h-4 text-cyan-400" /> Interactive 3D Tumour Visualisation
                    </span>
                    <span className="font-mono text-slate-400">{geometry?.unit}</span>
                  </div>
                  <TumourViewer3D geometry={geometry} />
                  <p className="text-[11px] text-slate-400 leading-relaxed">{geometry?.note}</p>
                </div>
              </div>

              {/* Save Analysis Note */}
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Save Measurement Review to Patient Record
                  </h3>
                  <span className="text-xs text-slate-400">
                    {scan.patient_name} ({scan.patient_code})
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Enter clinical measurement notes or verification remarks..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
                />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    {savedMsg && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                        <CheckCircle2 className="w-4 h-4" /> {savedMsg}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      disabled={exporting}
                      className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-4 py-2 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-60"
                    >
                      {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                      Export Report PDF
                    </button>
                    <button
                      onClick={handleSaveAnalysis}
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-60"
                    >
                      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save Analysis
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Metric({ label, value, sub }) {
  return (
    <div className="glass-panel rounded-2xl p-4 space-y-1">
      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{label}</div>
      <div className="font-display text-xl font-bold text-white">{value}</div>
      <div className="text-[11px] text-cyan-300/80 font-mono">{sub}</div>
    </div>
  )
}
