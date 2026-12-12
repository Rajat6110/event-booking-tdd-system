import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalUser, renderWithAuth } from '../test/render'
import EventDetailPage from './EventDetailPage'

function respond(status, body) {
  return Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) })
}

function openEvent(path, status, body) {
  globalThis.fetch = vi.fn(() => respond(status, body))
  renderWithAuth(<EventDetailPage />, { user: normalUser, route: path, path: '/events/:id' })
}

describe('EventDetailPage', () => {
  afterEach(() => vi.restoreAllMocks())

  it('says the event was not found for an unknown id', async () => {
    openEvent('/events/999', 404, { detail: 'Event not found' })

    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument()
  })

  it('says the event was not found for an id that is not a number', async () => {
    openEvent('/events/abc', 422, { detail: [{ loc: ['path', 'event_id'], msg: 'Input should be a valid integer' }] })

    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument()
    expect(screen.queryByText('Please fix the highlighted fields')).not.toBeInTheDocument()
  })
})

describe('EventDetailPage booking', () => {
  afterEach(() => vi.restoreAllMocks())

  it('books tickets and shows the confirmation', async () => {
    const { mockApi, sampleBooking, sampleEvent } = await import('../test/api')
    const userEvent = (await import('@testing-library/user-event')).default
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /events/7': () => [200, sampleEvent()],
      'POST /events/7/book': (body) => [201, sampleBooking({ tickets: body.tickets, total_price: '4497.00', event: sampleEvent({ seats_available: 117 }) })],
    })
    renderWithAuth(<EventDetailPage />, { user: normalUser, route: '/events/7', path: '/events/:id' })

    await user.click(await screen.findByRole('button', { name: 'Add a ticket' }))
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }))
    await user.click(screen.getByRole('button', { name: 'Book 3 tickets' }))

    expect(await screen.findByRole('heading', { name: 'You’re going.' })).toBeInTheDocument()
    expect(screen.getByText('3 tickets for Midnight Ragas Live.')).toBeInTheDocument()
    expect(screen.getByText('117')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST').body).toEqual({ tickets: 3 })
  })

  it('shows a seat shortage and refreshes the seats left', async () => {
    const { mockApi, sampleEvent } = await import('../test/api')
    const userEvent = (await import('@testing-library/user-event')).default
    const user = userEvent.setup()
    let seats = 120
    mockApi({
      'GET /events/7': () => [200, sampleEvent({ seats_available: seats })],
      'POST /events/7/book': () => {
        seats = 1
        return [409, { detail: 'Not enough seats: only 1 left' }]
      },
    })
    renderWithAuth(<EventDetailPage />, { user: normalUser, route: '/events/7', path: '/events/:id' })

    await user.click(await screen.findByRole('button', { name: 'Add a ticket' }))
    await user.click(screen.getByRole('button', { name: 'Book 2 tickets' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough seats: only 1 left')
    expect(await screen.findByText('Only 1 seat left')).toBeInTheDocument()
  })
})
