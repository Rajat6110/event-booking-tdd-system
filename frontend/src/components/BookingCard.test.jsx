import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BookingCard from './BookingCard'

const now = new Date('2027-01-10T12:00:00Z')
const booking = (overrides = {}) => ({
  id: 31,
  tickets: 2,
  unit_price: '1499.00',
  total_price: '2998.00',
  status: 'confirmed',
  booked_at: '2027-01-02T09:15:00Z',
  cancelled_at: null,
  event: {
    id: 7,
    name: 'Midnight Ragas Live',
    venue: 'Phoenix Arena, Bengaluru',
    category: 'concert',
    starts_at: '2027-01-24T14:00:00Z',
    ticket_price: '1499.00',
    seats_available: 40,
  },
  ...overrides,
})

describe('BookingCard', () => {
  it('shows the event, tickets, total, booking date and status', () => {
    render(<BookingCard booking={booking()} now={now} onCancel={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Midnight Ragas Live' })).toBeInTheDocument()
    expect(screen.getByText('2 tickets')).toBeInTheDocument()
    expect(screen.getByText('₹2,998')).toBeInTheDocument()
    expect(screen.getByText(/booked on/i)).toBeInTheDocument()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
  })

  it('offers Cancel for a confirmed booking of an upcoming event', () => {
    render(<BookingCard booking={booking()} now={now} onCancel={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeInTheDocument()
  })

  it('hides Cancel for a cancelled booking', () => {
    render(<BookingCard booking={booking({ status: 'cancelled', cancelled_at: '2027-01-03T10:00:00Z' })} now={now} onCancel={vi.fn()} />)

    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
  })

  it('hides Cancel once the event has started', () => {
    const started = booking()
    started.event = { ...started.event, starts_at: '2027-01-10T11:00:00Z' }

    render(<BookingCard booking={started} now={now} onCancel={vi.fn()} />)

    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
    expect(screen.getByText('Event has started')).toBeInTheDocument()
  })
})
