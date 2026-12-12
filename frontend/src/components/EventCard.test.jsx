import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { normalUser, renderWithAuth } from '../test/render'
import EventCard from './EventCard'

const now = new Date('2027-01-10T12:00:00Z')
const event = (overrides = {}) => ({
  id: 7,
  event_code: 'ROCK24',
  name: 'Midnight Ragas Live',
  venue: 'Phoenix Arena, Bengaluru',
  category: 'concert',
  starts_at: '2027-01-24T14:00:00Z',
  ticket_price: '1499.00',
  seats_available: 120,
  ...overrides,
})

function renderCard(e) {
  return renderWithAuth(<EventCard event={e} now={now} />, { user: normalUser })
}

describe('EventCard', () => {
  it('shows the event with an enabled Book button', () => {
    renderCard(event())

    expect(screen.getByRole('heading', { name: 'Midnight Ragas Live' })).toBeInTheDocument()
    expect(screen.getByText('₹1,499')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /book/i })).toHaveAttribute('href', '/events/7')
  })

  it('disables Book for a sold-out event', () => {
    renderCard(event({ seats_available: 0 }))

    const button = screen.getByRole('button', { name: /sold out/i })
    expect(button).toBeDisabled()
    expect(screen.queryByRole('link', { name: /book/i })).not.toBeInTheDocument()
  })

  it('disables Book for an event that has already started', () => {
    renderCard(event({ starts_at: '2027-01-10T11:30:00Z' }))

    expect(screen.getByRole('button', { name: /event has started/i })).toBeDisabled()
  })

  it('warns when only a few seats are left', () => {
    renderCard(event({ seats_available: 8 }))

    expect(screen.getByText('8 left')).toBeInTheDocument()
  })
})
