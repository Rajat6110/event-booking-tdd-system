import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi, sampleEvent } from '../test/api'
import { normalUser, renderWithAuth } from '../test/render'
import DiscoverPage from './DiscoverPage'

const events = [
  sampleEvent(),
  sampleEvent({ id: 8, event_code: 'IPL', name: 'Mumbai Mavericks vs Chennai Chargers', venue: 'Wankhede Stadium, Mumbai', category: 'sports', seats_available: 0 }),
]

function renderPage(search) {
  const calls = mockApi({ 'GET /events': () => [200, events], 'GET /events/search': search })
  renderWithAuth(<DiscoverPage />, { user: normalUser })
  return calls
}

const searchUrls = (calls) => calls.filter((c) => c.path === '/events/search').map((c) => c.url)

describe('DiscoverPage', () => {
  it('features the next event with seats and lists all events', async () => {
    renderPage(() => [200, events])

    expect(await screen.findByRole('heading', { level: 1, name: /Midnight Ragas Live/ })).toBeInTheDocument()
    expect(await screen.findByText('2 events, soonest first')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sold out' })).toBeDisabled()
  })

  it('searches the backend with the chosen filters', async () => {
    const user = userEvent.setup()
    const calls = renderPage((_body, url) => [200, url.includes('category=sports') ? [events[1]] : events])
    await screen.findByText('2 events, soonest first')

    await user.type(screen.getByLabelText('Venue or city'), 'mumbai')
    await user.click(screen.getByRole('button', { name: 'Sports' }))

    expect(await screen.findByText('1 event, soonest first')).toBeInTheDocument()
    expect(searchUrls(calls).at(-1)).toBe('/api/events/search?venue=mumbai&category=sports')
  })

  it('catches a reversed date range without calling the backend', async () => {
    const user = userEvent.setup()
    const calls = renderPage(() => [200, events])
    await screen.findByText('2 events, soonest first')
    const before = searchUrls(calls).length

    await user.click(screen.getByText('Dates and price'))
    await user.type(screen.getByLabelText('From date'), '2027-02-01')
    await user.type(screen.getByLabelText('To date'), '2027-01-01')

    expect(await screen.findByRole('alert')).toHaveTextContent('The “from” date must be on or before the “to” date.')
    await new Promise((resolve) => setTimeout(resolve, 400)) // longer than the search debounce
    expect(searchUrls(calls).length).toBe(before)
  })

  it('shows an empty state with a way back when nothing matches', async () => {
    const user = userEvent.setup()
    renderPage((_body, url) => [200, url.includes('name=') ? [] : events])
    await screen.findByText('2 events, soonest first')

    await user.type(screen.getByLabelText('Event name'), 'zzzz')

    expect(await screen.findByRole('heading', { name: 'No events match' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    expect(await screen.findByText('2 events, soonest first')).toBeInTheDocument()
  })
})
