import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BookingPanel from './BookingPanel'

const now = new Date('2027-01-10T12:00:00Z')
const event = (overrides = {}) => ({
  id: 7,
  name: 'Midnight Ragas Live',
  starts_at: '2027-01-24T14:00:00Z',
  ticket_price: '1499.00',
  seats_available: 5,
  ...overrides,
})

function renderPanel(e = event(), onBook = vi.fn().mockResolvedValue({})) {
  render(<BookingPanel event={e} now={now} onBook={onBook} />)
  return { onBook, input: screen.queryByLabelText('Tickets') }
}

describe('BookingPanel', () => {
  it('starts at 1 ticket and shows the live total', async () => {
    const user = userEvent.setup()
    const { input } = renderPanel()

    expect(input).toHaveValue('1')
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }))

    expect(input).toHaveValue('2')
    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹2,998')
    expect(screen.getByRole('button', { name: 'Book 2 tickets' })).toBeEnabled()
  })

  it('books the chosen number of tickets', async () => {
    const user = userEvent.setup()
    const { onBook, input } = renderPanel()

    await user.clear(input)
    await user.type(input, '3')
    await user.click(screen.getByRole('button', { name: 'Book 3 tickets' }))

    expect(onBook).toHaveBeenCalledWith(3)
  })

  it.each([
    ['0', 'Choose at least 1 ticket'],
    ['2.5', 'Tickets must be a whole number'],
    ['9', 'Only 5 seats left'],
  ])('rejects %j and disables booking', async (value, message) => {
    const user = userEvent.setup()
    const { onBook, input } = renderPanel()

    await user.clear(input)
    await user.type(input, value)

    expect(screen.getByText(message)).toBeInTheDocument()
    const book = screen.getByRole('button', { name: /^book/i })
    expect(book).toBeDisabled()
    await user.click(book)
    expect(onBook).not.toHaveBeenCalled()
  })

  it('cannot step below 1 or above the seats left', async () => {
    const user = userEvent.setup()
    renderPanel(event({ seats_available: 2 }))

    expect(screen.getByRole('button', { name: 'Remove a ticket' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }))
    expect(screen.getByRole('button', { name: 'Add a ticket' })).toBeDisabled()
  })

  it('disables booking for a sold-out event', () => {
    renderPanel(event({ seats_available: 0 }))

    expect(screen.getByRole('button', { name: 'Sold out' })).toBeDisabled()
    expect(screen.queryByLabelText('Tickets')).not.toBeInTheDocument()
  })

  it('disables booking for an event that has started', () => {
    renderPanel(event({ starts_at: '2027-01-10T10:00:00Z' }))

    expect(screen.getByRole('button', { name: 'Event has started' })).toBeDisabled()
  })

  it('shows the server message when booking fails', async () => {
    const user = userEvent.setup()
    const onBook = vi.fn().mockRejectedValue(new Error('Not enough seats: only 1 left'))
    renderPanel(event(), onBook)

    await user.click(screen.getByRole('button', { name: 'Book 1 ticket' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough seats: only 1 left')
  })
})
