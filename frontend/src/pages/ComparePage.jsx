import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { AlertTriangle, GitCompareArrows, Loader2 } from 'lucide-react'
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
import { ProtectedScanImage } from '../components/ScanViewer'
import { AnalysisModeBadge, CalibrationBadge } from '../components/StatusBadge'

export default function ComparePage() {
  const [searchParams] = useSearchParams()
  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState(searchParams.get('patient') || '')
  const [patientScans, setPatientScans] = useState([])
  const [baselineId, setBaselineId] = useState('')
  const [currentId, setCurrentId] = useState('')
  const [layer, setLayer] = useState('overlay')

  const [comparison, setComparison] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [saveNotes, setSaveNotes] = useState('')
  const [savingCmp, setSavingCmp] = useState(false)
  const [savedCmpMsg, setSavedCmpMsg] = useState('')

  const handleSaveComparison = async () => {
    if (!baselineId || !currentId) return
    setSavingCmp(true)
    setSavedCmpMsg('')
    setError('')
    try {
      await apiRequest('/api/scans/compare/save', {
        method: 'POST',
        body: JSON.stringify({
          baseline_scan_id: Number(baselineId),
          current_scan_id: Number(currentId),
          summary_notes: saveNotes,
        }),
      })
      setSavedCmpMsg('Comparison saved to Patient History & Reports.')
      setSaveNotes('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingCmp(false)
    }
  }

  useEffect(() => {
    apiRequest('/api/patients')
      .then((list) => {
        setPatients(list)
        if (!patientId && list.length > 0) {
          const withScans = list.find((p) => p.scan_count >= 2) || list[0]
          setPatientId(String(withScans.id))
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!patientId) {
      setPatientScans([])
      setBaselineId('')
      setCurrentId('')
      setComparison(null)
      return
    }
    apiRequest(`/api/patients/${patientId}/scans`)
      .then((scans) => {
        const sorted = [...scans].sort((a, b) => a.scan_date.localeCompare(b.scan_date))
        setPatientScans(sorted)
        if (sorted.length >= 2) {
          setBaselineId(String(sorted[0].id))
          setCurrentId(String(sorted[sorted.length - 1].id))
        } else {
          setBaselineId(sorted[0] ? String(sorted[0].id) : '')
          setCurrentId('')
          setComparison(null)
        }
      })
      .catch(() => {})
  }, [patientId])

  const runCompare = async () => {
    if (!baselineId || !currentId) return
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest(
        `/api/scans/compare?baseline_id=${baselineId}&current_id=${currentId}`
      )
      setComparison(data)
    } catch (err) {
      setError(err.message)
      setComparison(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (baselineId && currentId && baselineId !== currentId) {
      runCompare()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baselineId, currentId])

  const hasCalVolume =
    comparison?.timeline?.some((t) => t.volume_cm3 != null) || false

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Previous MRI Comparison</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Compare longitudinal MRI scans side by side and track changes in size and segmentation.
          </p>
        </div>
        <Link
          to="/analyze"
          className="rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200"
        >
          + Upload Follow-Up Scan
        </Link>
      </div>

      {/* Selector panel */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Patient</label>
          <select
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            <option value="">Select patient...</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.patient_code} — {p.full_name} ({p.scan_count})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Baseline Scan</label>
          <select
            value={baselineId}
            onChange={(e) => setBaselineId(e.target.value)}
            disabled={patientScans.length === 0}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            {patientScans.map((s) => (
              <option key={s.id} value={s.id}>
                {s.scan_date} — {s.original_filename}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Current Scan</label>
          <select
            value={currentId}
            onChange={(e) => setCurrentId(e.target.value)}
            disabled={patientScans.length < 2}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            {patientScans.map((s) => (
              <option key={s.id} value={s.id}>
                {s.scan_date} — {s.original_filename}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Display Layer</label>
          <select
            value={layer}
            onChange={(e) => setLayer(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            <option value="overlay">Segmented Overlay</option>
            <option value="contour">Boundary Contours</option>
            <option value="original">Original MRI</option>
            <option value="mask">Binary Mask</option>
          </select>
        </div>
      </div>

      {patientScans.length < 2 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center space-y-3">
          <GitCompareArrows className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="text-sm font-medium text-slate-300">
            At least two MRI scans for the same patient are required to compare
          </div>
          <p className="text-xs text-slate-500">
            Upload a previous or follow-up MRI scan under this patient record to enable longitudinal
            comparison and trend charts.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-400" /> Loading comparison...
        </div>
      )}

      {comparison && !loading && (
        <div className="space-y-6">
          {comparison.comparison_notes.length > 0 && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-1 text-xs text-amber-200">
              <div className="font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Comparison Considerations
              </div>
              {comparison.comparison_notes.map((n, i) => (
                <p key={i}>• {n}</p>
              ))}
            </div>
          )}

          {/* Side-by-side scans */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <CompareImageCard title="Baseline MRI" scan={comparison.baseline_scan} kind={layer} />
            <CompareImageCard title="Current MRI" scan={comparison.current_scan} kind={layer} />
          </div>

          {/* Delta comparison table */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Measurement Delta Analysis</h2>
              <span className="text-xs font-mono text-indigo-300">
                Interval: {comparison.days_between} day(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-5 py-3 text-left font-medium">Metric</th>
                    <th className="px-5 py-3 text-left font-medium">
                      Baseline ({comparison.baseline_scan.scan_date})
                    </th>
                    <th className="px-5 py-3 text-left font-medium">
                      Current ({comparison.current_scan.scan_date})
                    </th>
                    <th className="px-5 py-3 text-left font-medium">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  <DeltaRow
                    label="Candidate Regions"
                    oldVal={comparison.baseline_scan.candidate_region_count}
                    newVal={comparison.current_scan.candidate_region_count}
                    delta={comparison.deltas.region_count}
                  />
                  <DeltaRow
                    label="Segmented Area (px)"
                    oldVal={`${comparison.baseline_scan.segmented_area_px} px`}
                    newVal={`${comparison.current_scan.segmented_area_px} px`}
                    delta={comparison.deltas.area_px}
                    unit="px"
                  />
                  <DeltaRow
                    label="Length (mm)"
                    oldVal={fmt(comparison.baseline_scan.length_mm, 'mm')}
                    newVal={fmt(comparison.current_scan.length_mm, 'mm')}
                    delta={comparison.deltas.length_mm}
                    unit="mm"
                  />
                  <DeltaRow
                    label="Width (mm)"
                    oldVal={fmt(comparison.baseline_scan.width_mm, 'mm')}
                    newVal={fmt(comparison.current_scan.width_mm, 'mm')}
                    delta={comparison.deltas.width_mm}
                    unit="mm"
                  />
                  <DeltaRow
                    label="Height (mm)"
                    oldVal={fmt(comparison.baseline_scan.height_mm, 'mm')}
                    newVal={fmt(comparison.current_scan.height_mm, 'mm')}
                    delta={comparison.deltas.height_mm}
                    unit="mm"
                  />
                  <DeltaRow
                    label="Volume (cm³)"
                    oldVal={fmt(comparison.baseline_scan.volume_cm3, 'cm³')}
                    newVal={fmt(comparison.current_scan.volume_cm3, 'cm³')}
                    delta={comparison.deltas.volume_cm3}
                    unit="cm³"
                  />
                </tbody>
              </table>
            </div>
          </div>

          {/* Trend chart */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">
              Timeline Progression ({hasCalVolume ? 'Volume cm³' : 'Segmented Area px'})
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={comparison.timeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="scan_date" stroke="#64748b" fontSize={12} />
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
                    dataKey={hasCalVolume ? 'volume_cm3' : 'segmented_area_px'}
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    dot={{ fill: '#22d3ee', r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Save Comparison Summary */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Save Comparison Report to Patient Record
            </h2>
            <textarea
              rows={2}
              value={saveNotes}
              onChange={(e) => setSaveNotes(e.target.value)}
              placeholder="Summarize observed measurement differences and recommended follow-up (distinguish measurements from clinical conclusions)..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-emerald-300">{savedCmpMsg}</span>
              <button
                type="button"
                onClick={handleSaveComparison}
                disabled={savingCmp}
                className="rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-60"
              >
                {savingCmp ? 'Saving...' : 'Save Comparison'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function fmt(val, unit) {
  return val != null ? `${val} ${unit}` : 'Unavailable'
}

function CompareImageCard({ title, scan, kind }) {
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
            {title}
          </div>
          <div className="text-sm font-semibold text-white">{scan.scan_date}</div>
        </div>
        <div className="flex items-center gap-2">
          <AnalysisModeBadge mode={scan.analysis_mode} compact />
          <CalibrationBadge available={scan.calibration_available} source={scan.calibration_source} />
        </div>
      </div>
      <div className="aspect-square bg-black">
        <ProtectedScanImage
          scanId={scan.id}
          kind={kind}
          alt={title}
          className="w-full h-full object-contain"
        />
      </div>
      <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
        <span>{scan.modality}</span>
        <Link to={`/scans/${scan.id}`} className="text-indigo-400 hover:text-indigo-300">
          Full Report →
        </Link>
      </div>
    </div>
  )
}

function DeltaRow({ label, oldVal, newVal, delta, unit = '' }) {
  let changeText = '—'
  let color = 'text-slate-400'
  if (delta?.available) {
    const sign = delta.absolute > 0 ? '+' : ''
    changeText = `${sign}${delta.absolute}${unit ? ` ${unit}` : ''}`
    if (delta.percent != null) {
      changeText += ` (${sign}${delta.percent}%)`
    }
    color =
      delta.absolute > 0
        ? 'text-rose-300'
        : delta.absolute < 0
        ? 'text-emerald-300'
        : 'text-slate-300'
  }
  return (
    <tr>
      <td className="px-5 py-3 font-medium text-slate-200">{label}</td>
      <td className="px-5 py-3 text-slate-300 font-mono text-xs">{oldVal}</td>
      <td className="px-5 py-3 text-slate-300 font-mono text-xs">{newVal}</td>
      <td className={`px-5 py-3 font-mono text-xs font-semibold ${color}`}>{changeText}</td>
    </tr>
  )
}
