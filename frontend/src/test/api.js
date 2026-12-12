// Test helper: a fake backend. Routes are "METHOD /path" -> handler(body, url)
// returning [status, json]. Unmatched requests fail the test loudly.
import { vi } from 'vitest'

export function mockApi(routes) {
  const calls = []
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const [path] = url.replace(/^\/api/, '').split('?')
    const body = options.body ? JSON.parse(options.body) : undefined
    calls.push({ method, url, path, body, headers: options.headers })
    const handler = routes[`${method} ${path}`]
    if (!handler) throw new Error(`No fake route for ${method} ${path}`)
    const [status, json] = await handler(body, url)
    return { ok: status >= 200 && status < 300, status, json: async () => json }
  })
  return calls
}

const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString()

export const sampleEvent = (overrides = {}) => ({
  id: 7,
  event_code: 'RAGAS27',
  name: 'Midnight Ragas Live',
  venue: 'Phoenix Arena, Bengaluru',
  category: 'concert',
  starts_at: inDays(10),
  ticket_price: '1499.00',
  seats_available: 120,
  ...overrides,
})

export const sampleBooking = (overrides = {}) => ({
  id: 31,
  user_id: 2,
  event_id: 7,
  tickets: 2,
  unit_price: '1499.00',
  total_price: '2998.00',
  status: 'confirmed',
  booked_at: inDays(-2),
  cancelled_at: null,
  event: sampleEvent(),
  ...overrides,
})
