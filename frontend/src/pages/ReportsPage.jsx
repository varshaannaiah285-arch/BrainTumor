import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileDown, FileText, GitCompareArrows, Loader2, Plus } from 'lucide-react'
import { apiRequest, downloadProtectedFile } from '../api'

export default function ReportsPage() {
  const [reports, setReports] = useState([])
  const [scans, setScans] = useState([])
  const [comparisons, setComparisons] = useState([])
  const [selectedScanId, setSelectedScanId] = useState('')
  const [generating, setGenerating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [r, s, c] = await Promise.all([
        apiRequest('/api/reports'),
        apiRequest('/api/scans'),
        apiRequest('/api/scans/comparisons/list'),
      ])
      setReports(r)
      setScans(s)
      setComparisons(c)
      if (!selectedScanId && s.length > 0) setSelectedScanId(String(s[0].id))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleGenerate = async () => {
    if (!selectedScanId) return
    setGenerating(true)
    setError('')
    try {
      const rpt = await apiRequest('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ scan_id: Number(selectedScanId) }),
      })
      await load()
      await downloadProtectedFile(`/api/reports/${rpt.id}/pdf`, `${rpt.report_code}.pdf`)
    } catch (err) {
      setError(err.message)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-cyan-200">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-400" /> Loading PDF reports archive...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">PDF Reports Archive</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Download generated medical MRI analysis PDFs or create a new report from any analysed scan.
          </p>
        </div>
        <Link
          to="/dashboard"
          className="rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
        >
          Return to Dashboard
        </Link>
      </div>

      {/* Generate new PDF report */}
      {scans.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <select
            value={selectedScanId}
            onChange={(e) => setSelectedScanId(e.target.value)}
            className="flex-1 min-w-[260px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white"
          >
            {scans.map((s) => (
              <option key={s.id} value={s.id}>
                {s.patient_code} · {s.patient_name} — {s.scan_date} ({s.modality})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-60"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Generate Report PDF
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Generated PDFs */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cyan-500/15 flex items-center gap-2">
          <FileText className="w-4 h-4 text-cyan-400" />
          <h2 className="font-display text-sm font-semibold text-white">
            Generated PDF Reports ({reports.length})
          </h2>
        </div>
        {reports.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No PDF reports generated yet. Select a scan above to generate one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-950/60 text-[11px] font-mono uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-left">Report ID</th>
                  <th className="px-4 py-3 text-left">Patient</th>
                  <th className="px-4 py-3 text-left">Scan Date</th>
                  <th className="px-4 py-3 text-left">Reviewed By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-cyan-500/5">
                    <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                      {r.report_code}
                      {r.is_demo && (
                        <span className="ml-2 rounded bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 text-[9px] text-amber-300">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{r.patient_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{r.patient_code}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">{r.scan_date}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{r.generated_by_name}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <Link
                        to={`/scans/${r.scan_id}`}
                        className="text-xs text-slate-300 hover:text-cyan-300"
                      >
                        Inspect
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          downloadProtectedFile(`/api/reports/${r.id}/pdf`, `${r.report_code}.pdf`)
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 hover:bg-cyan-500/25 px-3 py-1 text-xs font-semibold text-cyan-200 cursor-pointer"
                      >
                        <FileDown className="w-3 h-3" /> Download PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Saved Comparisons */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-cyan-500/15 flex items-center gap-2">
          <GitCompareArrows className="w-4 h-4 text-sky-400" />
          <h2 className="font-display text-sm font-semibold text-white">
            Saved MRI Comparisons ({comparisons.length})
          </h2>
        </div>
        {comparisons.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No saved comparisons yet.</div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {comparisons.map((c) => (
              <div key={c.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-white">
                    {c.patient_name}{' '}
                    <span className="font-mono text-xs text-cyan-300/80">({c.patient_code})</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {c.baseline_date} → {c.current_date} ({c.days_between} days)
                  </div>
                  {c.summary_notes && <p className="text-xs text-slate-300 mt-1">{c.summary_notes}</p>}
                </div>
                <Link
                  to={`/compare?patient=${c.patient_id}`}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                >
                  Open Comparison →
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
