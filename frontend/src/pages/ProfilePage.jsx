import { useState } from 'react'
import { CheckCircle2, Loader2, Lock, UserCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../api'

export default function ProfilePage() {
  const { user } = useAuth()
  const [fullName, setFullName] = useState(user?.full_name || '')
  const [designation, setDesignation] = useState(user?.medical_designation || '')
  const [organization, setOrganization] = useState(user?.organization || '')
  const [department, setDepartment] = useState(user?.department || '')
  const [licenseId, setLicenseId] = useState(user?.license_id || '')

  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const [currPw, setCurrPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [pwErr, setPwErr] = useState('')
  const [pwSaving, setPwSaving] = useState(false)

  const saveProfile = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMsg('')
    setErr('')
    try {
      await apiRequest('/api/auth/me', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          medical_designation: designation,
          organization,
          department,
          license_id: licenseId,
        }),
      })
      setMsg('Profile updated successfully. Refresh to see updated sidebar details.')
    } catch (error) {
      setErr(error.message)
    } finally {
      setSaving(false)
    }
  }

  const updatePassword = async (e) => {
    e.preventDefault()
    setPwSaving(true)
    setPwMsg('')
    setPwErr('')
    try {
      const res = await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currPw, new_password: newPw }),
      })
      setPwMsg(res.message)
      setCurrPw('')
      setNewPw('')
    } catch (error) {
      setPwErr(error.message)
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Clinician Profile</h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Manage your authorised medical credentials and account security.
        </p>
      </div>

      <form onSubmit={saveProfile} className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <UserCircle className="w-5 h-5 text-cyan-400" /> Account Details
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full Name" value={fullName} onChange={setFullName} required />
          <Field label="Email (read-only)" value={user?.email || ''} disabled />
          <Field label="Medical Designation" value={designation} onChange={setDesignation} placeholder="e.g., Neuro-Radiologist" />
          <Field label="Hospital / Organisation" value={organization} onChange={setOrganization} placeholder="Medical Center" />
          <Field label="Department" value={department} onChange={setDepartment} />
          <Field label="Medical License ID" value={licenseId} onChange={setLicenseId} />
        </div>

        {err && <div className="text-xs text-rose-300">{err}</div>}
        {msg && (
          <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4" /> {msg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-60"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Profile
          </button>
        </div>
      </form>

      <form onSubmit={updatePassword} className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Lock className="w-4 h-4 text-cyan-400" /> Change Password
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currPw}
              onChange={(e) => setCurrPw(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>
        {pwErr && <div className="text-xs text-rose-300">{pwErr}</div>}
        {pwMsg && (
          <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4" /> {pwMsg}
          </div>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-5 py-2 text-xs font-semibold text-cyan-200 cursor-pointer disabled:opacity-60"
          >
            {pwSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Update Password
          </button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, value, onChange, required = false, disabled = false, placeholder = '' }) {
  return (
    <div>
      <label className="block text-xs text-slate-300 mb-1">{label}</label>
      <input
        type="text"
        required={required}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange && onChange(e.target.value)}
        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-60"
      />
    </div>
  )
}
