export function AnalysisModeBadge({ mode, compact = false }) {
  const isModel = mode === 'model_backed'
  if (isModel) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        {compact ? 'Model-Backed' : 'Trained ResNet18 + Overlay'}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 text-xs font-medium text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      {compact ? 'Prototype Mode' : 'Prototype Heuristic (No Trained Weights)'}
    </span>
  )
}

export function ReviewStatusBadge({ status }) {
  const styles = {
    reviewed: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
    flagged: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
    pending_review: 'bg-sky-500/15 border-sky-500/35 text-sky-300',
  }
  const labels = {
    reviewed: 'Reviewed',
    flagged: 'Flagged',
    pending_review: 'Pending Review',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status] || styles.pending_review}`}
    >
      {labels[status] || status}
    </span>
  )
}

export function CalibrationBadge({ available, source }) {
  if (available) {
    const label =
      source === 'dicom'
        ? 'DICOM Calibrated'
        : source === 'nifti'
        ? 'NIfTI Calibrated'
        : source === 'manual'
        ? 'Manual Spacing'
        : 'Calibrated'
    return (
      <span className="inline-flex items-center rounded-full bg-cyan-500/15 border border-cyan-500/35 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
        {label}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-700/60 border border-slate-600 px-2.5 py-0.5 text-xs font-medium text-slate-300">
      Uncalibrated (px only)
    </span>
  )
}

export function PatientStatusBadge({ status }) {
  const styles = {
    active: 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300',
    under_review: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
    follow_up: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300',
    discharged: 'bg-slate-600/30 border-slate-600 text-slate-300',
  }
  const labels = {
    active: 'Active',
    under_review: 'Under Review',
    follow_up: 'Follow-Up',
    discharged: 'Discharged',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status] || styles.active}`}
    >
      {labels[status] || status}
    </span>
  )
}
