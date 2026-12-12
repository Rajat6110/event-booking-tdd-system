import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi, sampleBooking } from '../test/api'
import { normalUser, renderWithAuth } from '../test/render'
import MyBookingsPage from './MyBookingsPage'

const renderPage = () => renderWithAuth(<MyBookingsPage />, { user: normalUser, route: '/bookings', path: '/bookings' })

describe('MyBookingsPage', () => {
  it('lists bookings and filters them by status', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /bookings/me': () => [200, [sampleBooking(), sampleBooking({ id: 32, status: 'cancelled', cancelled_at: new Date().toISOString() })]],
    })
    renderPage()

    expect(await screen.findAllByRole('listitem')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /cancelled/i }))

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(within(items[0]).getByText('Cancelled')).toBeInTheDocument()
  })

  it('cancels a booking after confirmation and updates it in place', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /bookings/me': () => [200, [sampleBooking()]],
      'POST /bookings/31/cancel': () => [200, sampleBooking({ status: 'cancelled', cancelled_at: new Date().toISOString() })],
    })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }))

    expect(await screen.findByText('Booking cancelled. 2 seats were released.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain('POST /bookings/31/cancel')
  })

  it('shows the backend message when a cancel is refused', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /bookings/me': () => [200, [sampleBooking()]],
      'POST /bookings/31/cancel': () => [409, { detail: 'Event has already started' }],
    })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Event has already started')
  })

  it('invites the user to book when there are no bookings', async () => {
    mockApi({ 'GET /bookings/me': () => [200, []] })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'No bookings yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Find an event' })).toHaveAttribute('href', '/')
  })

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup()
    let fail = true
    mockApi({ 'GET /bookings/me': () => (fail ? [500, {}] : [200, []]) })
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong (error 500)')
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'No bookings yet' })).toBeInTheDocument()
  })
})
