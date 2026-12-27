import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react'
import { apiRequest } from '../api'
import { AnalysisModeBadge } from '../components/StatusBadge'

export default function SystemInfoPage() {
  const [status, setStatus] = useState(null)
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      apiRequest('/api/system/model-status'),
      apiRequest('/api/system/audit-logs?limit=50'),
    ])
      .then(([ms, al]) => {
        setStatus(ms)
        setLogs(al)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-400" /> Loading system diagnostics...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Model Status & Audit Trail</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Checkpoint availability, security controls, and clinical access audit logs.
        </p>
      </div>

      {status && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Activity className="w-5 h-5 text-indigo-400" />
              <h2 className="text-base font-semibold text-white">AI / ML Engine Diagnostics</h2>
            </div>
            <AnalysisModeBadge mode={status.active_mode} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatusTile
              ok={status.classifier_available}
              title="Tumour Classifier (ResNet18)"
              detail={status.classifier_path}
            />
            <StatusTile
              ok={status.verification_available}
              title="MRI Verification Model"
              detail={status.verification_path}
            />
            <StatusTile
              ok={status.gradcam_available}
              title="Grad-CAM Explainability"
              detail={status.gradcam_available ? 'Active' : 'Requires classifier checkpoint'}
            />
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">{status.note}</p>
        </div>
      )}

      {/* Security Controls Summary */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-3">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <ShieldCheck className="w-5 h-5 text-emerald-400" /> Privacy & Security Posture
        </div>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-slate-300">
          <li>• Bcrypt password hashing (cost factor 12)</li>
          <li>• Signed HS256 JWT bearer authentication on all API routes</li>
          <li>• Protected binary image streaming (no public /uploads exposure)</li>
          <li>• UUID-isolated storage with path-traversal validation</li>
          <li>• DICOM metadata anonymized (no patient name/ID tags copied)</li>
          <li>• Security headers (`nosniff`, `DENY`, strict referrer policy)</li>
        </ul>
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-semibold text-white">Recent Access & Audit Logs</h2>
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase sticky top-0">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Timestamp</th>
                <th className="px-4 py-2.5 text-left font-medium">User</th>
                <th className="px-4 py-2.5 text-left font-medium">Action</th>
                <th className="px-4 py-2.5 text-left font-medium">Resource</th>
                <th className="px-4 py-2.5 text-left font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2 text-slate-400 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2 text-slate-200">{log.user_email || 'anonymous'}</td>
                  <td className="px-4 py-2 text-indigo-300">{log.action}</td>
                  <td className="px-4 py-2 text-slate-400">
                    {log.resource_type}
                    {log.resource_id ? `#${log.resource_id}` : ''}
                  </td>
                  <td className="px-4 py-2 text-slate-400 truncate max-w-xs">{log.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function StatusTile({ ok, title, detail }) {
  return (
    <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex items-start gap-3">
      {ok ? (
        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
      ) : (
        <XCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
      )}
      <div className="min-w-0">
        <div className="text-sm font-medium text-white">{title}</div>
        <div className="text-xs font-mono text-slate-400 truncate mt-0.5">{detail}</div>
      </div>
    </div>
  )
}
