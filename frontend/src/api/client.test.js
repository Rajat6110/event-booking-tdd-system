import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest, setToken, setUnauthorizedHandler } from './client'

function respond(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}

describe('apiRequest', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn()
  })
  afterEach(() => {
    setUnauthorizedHandler(null)
  })

  it('calls /api with JSON and the saved token', async () => {
    setToken('abc123')
    fetch.mockReturnValue(respond(200, [{ id: 1 }]))

    const data = await apiRequest('/events')

    expect(data).toEqual([{ id: 1 }])
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/events')
    expect(options.headers.Authorization).toBe('Bearer abc123')
  })

  it('sends a JSON body', async () => {
    fetch.mockReturnValue(respond(201, { id: 9 }))

    await apiRequest('/events/1/book', { method: 'POST', body: { tickets: 2 } })

    const [, options] = fetch.mock.calls[0]
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(options.body).toBe('{"tickets":2}')
  })

  it('returns null for 204 No Content', async () => {
    fetch.mockReturnValue(Promise.resolve({ ok: true, status: 204, json: () => Promise.reject() }))

    await expect(apiRequest('/events/1', { method: 'DELETE' })).resolves.toBeNull()
  })

  it('turns a business error into an ApiError with the backend message', async () => {
    fetch.mockReturnValue(respond(409, { detail: 'Not enough seats: only 3 left' }))

    const error = await apiRequest('/events/1/book', { method: 'POST', body: { tickets: 9 } }).catch((e) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
    expect(error.message).toBe('Not enough seats: only 3 left')
  })

  it('turns FastAPI validation errors into per-field messages', async () => {
    fetch.mockReturnValue(
      respond(422, {
        detail: [
          { loc: ['body', 'ticket_price'], msg: 'Input should be greater than or equal to 0' },
          { loc: ['body', 'starts_at'], msg: 'Value error, Event must start in the future' },
        ],
      }),
    )

    const error = await apiRequest('/events', { method: 'POST', body: {} }).catch((e) => e)

    expect(error.status).toBe(422)
    expect(error.message).toBe('Please fix the highlighted fields')
    expect(error.fieldErrors).toEqual({
      ticket_price: 'Input should be greater than or equal to 0',
      starts_at: 'Event must start in the future',
    })
  })

  it('reports a network failure clearly', async () => {
    fetch.mockReturnValue(Promise.reject(new TypeError('Failed to fetch')))

    const error = await apiRequest('/events').catch((e) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.message).toBe('Cannot reach the server. Check your connection and try again.')
  })

  it('calls the unauthorized handler on 401 for a logged-in request', async () => {
    setToken('expired')
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    fetch.mockReturnValue(respond(401, { detail: 'Could not validate credentials' }))

    await apiRequest('/events').catch(() => {})

    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('does not treat a wrong password on login as an expired session', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    fetch.mockReturnValue(respond(401, { detail: 'Incorrect email or password' }))

    const error = await apiRequest('/auth/login', { method: 'POST', body: {} }).catch((e) => e)

    expect(error.message).toBe('Incorrect email or password')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})
