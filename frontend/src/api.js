const API_BASE = ''

export function getToken() {
  return localStorage.getItem('nv_token')
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('nv_token', token)
  } else {
    localStorage.removeItem('nv_token')
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken()
  const headers = { ...(options.headers || {}) }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (res.status === 401) {
    setToken(null)
    if (!path.includes('/api/auth/login')) {
      window.dispatchEvent(new CustomEvent('nv-auth-expired'))
    }
  }

  if (res.status === 204) {
    return null
  }

  let data = null
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    data = await res.json()
  } else {
    const text = await res.text()
    data = text ? { detail: text } : null
  }

  if (!res.ok) {
    const message =
      (data && (data.detail || data.message)) || `Request failed with status ${res.status}`
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message))
  }

  return data
}

export async function fetchProtectedBlobUrl(path) {
  const token = getToken()
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    throw new Error(`Unable to load image asset (${res.status})`)
  }
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}

export async function downloadProtectedFile(path, filename = 'report.pdf') {
  const token = getToken()
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
