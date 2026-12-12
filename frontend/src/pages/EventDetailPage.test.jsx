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
