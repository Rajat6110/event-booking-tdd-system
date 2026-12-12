// One place that talks to the backend. Every request goes to /api (Vite
// proxies it to FastAPI in development), carries the saved token, and turns
// error responses into an ApiError with a message the UI can show as-is.

let token = null
let onUnauthorized = null

export function setToken(value) {
  token = value
}

// Called when a logged-in request gets 401: the token expired or was revoked.
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

export class ApiError extends Error {
  constructor(status, message, fieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

const NETWORK_MESSAGE = 'Cannot reach the server. Check your connection and try again.'

// FastAPI validation errors: {"detail": [{"loc": ["body", "field"], "msg": "..."}]}
function toFieldErrors(details) {
  const errors = {}
  for (const item of details) {
    const field = item.loc?.[item.loc.length - 1] ?? 'form'
    errors[field] = String(item.msg).replace(/^Value error, /, '')
  }
  return errors
}

async function toError(response) {
  const body = await response.json().catch(() => null)
  const detail = body?.detail
  if (Array.isArray(detail)) {
    return new ApiError(response.status, 'Please fix the highlighted fields', toFieldErrors(detail))
  }
  if (typeof detail === 'string') return new ApiError(response.status, detail)
  return new ApiError(response.status, `Something went wrong (error ${response.status}). Please try again.`)
}

function withQuery(path, params) {
  if (!params) return path
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, value)
  }
  const text = query.toString()
  return text ? `${path}?${text}` : path
}

export async function apiRequest(path, { method = 'GET', body, params } = {}) {
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch(`/api${withQuery(path, params)}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE)
  }

  if (response.status === 204) return null
  if (response.ok) return response.json()

  const error = await toError(response)
  // A wrong password on the login form is not an expired session.
  if (response.status === 401 && token && path !== '/auth/login' && onUnauthorized) {
    onUnauthorized()
  }
  throw error
}
