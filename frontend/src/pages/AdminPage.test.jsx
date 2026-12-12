import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi, sampleEvent } from '../test/api'
import { adminUser, renderWithAuth } from '../test/render'
import AdminPage from './AdminPage'

const renderPage = () => renderWithAuth(<AdminPage />, { user: adminUser, route: '/admin', path: '/admin' })
const nextYear = `${new Date().getFullYear() + 1}-02-14T06:30`

async function fillForm(user, code = 'DAWN27') {
  await user.type(screen.getByLabelText('Event code'), code)
  await user.type(screen.getByLabelText('Name'), 'Carnatic Dawn')
  await user.type(screen.getByLabelText('Venue'), 'Music Academy, Chennai')
  await user.type(screen.getByLabelText('Starts at'), nextYear)
  await user.type(screen.getByLabelText('Ticket price (₹)'), '999')
  await user.type(screen.getByLabelText('Seats'), '150')
}

describe('AdminPage', () => {
  it('lists upcoming events', async () => {
    mockApi({ 'GET /events': () => [200, [sampleEvent()]] })
    renderPage()

    expect(await screen.findByRole('row', { name: /Midnight Ragas Live/ })).toBeInTheDocument()
  })

  it('validates the form before sending', async () => {
    const user = userEvent.setup()
    const calls = mockApi({ 'GET /events': () => [200, []] })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Create event' }))

    expect(screen.getByText('Enter an event code')).toBeInTheDocument()
    expect(screen.getByText('Choose a start date and time')).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('creates an event and adds it to the table', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /events': () => [200, []],
      'POST /events': (body) => [201, { ...body, id: 40, ticket_price: '999.00' }],
    })
    renderPage()
    await screen.findByRole('heading', { name: 'No upcoming events' })

    await fillForm(user)
    await user.click(screen.getByRole('button', { name: 'Create event' }))

    expect(await screen.findByRole('row', { name: /Carnatic Dawn/ })).toBeInTheDocument()
    expect(screen.getByText('Carnatic Dawn created')).toBeInTheDocument()
    const sent = calls.find((c) => c.method === 'POST').body
    expect(sent).toMatchObject({ event_code: 'DAWN27', seats_available: 150, ticket_price: '999' })
  })

  it('shows a duplicate event code from the backend', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /events': () => [200, []],
      'POST /events': () => [409, { detail: 'Event code already exists' }],
    })
    renderPage()
    await screen.findByRole('heading', { name: 'No upcoming events' })

    await fillForm(user, 'RAGAS27')
    await user.click(screen.getByRole('button', { name: 'Create event' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Event code already exists')
  })

  it('edits an event in the side form', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /events': () => [200, [sampleEvent()]],
      'PUT /events/7': (body) => [200, { ...sampleEvent(), ...body, id: 7 }],
    })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Edit Midnight Ragas Live' }))
    const price = screen.getByLabelText('Ticket price (₹)')
    expect(price).toHaveValue('1499.00')
    await user.clear(price)
    await user.type(price, '1599.00')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Changes saved')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'New event' })).toBeInTheDocument()
  })

  it('adds seats through the dialog, rejecting a fraction first', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /events': () => [200, [sampleEvent()]],
      'POST /events/7/add-seats': (body) => [200, sampleEvent({ seats_available: 120 + body.seats })],
    })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Add seats to Midnight Ragas Live' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Seats to add'), '2.5')
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }))
    expect(within(dialog).getByText('Enter a whole number of seats, 1 or more')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Seats to add'))
    await user.type(within(dialog).getByLabelText('Seats to add'), '30')
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }))

    expect(await screen.findByText('Added 30 seats to Midnight Ragas Live')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Midnight Ragas Live/ })).toHaveTextContent('150')
  })

  it('explains why an event with bookings cannot be deleted', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /events': () => [200, [sampleEvent()]],
      'DELETE /events/7': () => [409, { detail: 'Event has confirmed bookings and cannot be deleted' }],
    })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete Midnight Ragas Live' }))
    await user.click(screen.getByRole('button', { name: 'Delete event' }))

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
      'Event has confirmed bookings and cannot be deleted',
    )
  })

  it('deletes an event without bookings', async () => {
    const user = userEvent.setup()
    mockApi({ 'GET /events': () => [200, [sampleEvent()]], 'DELETE /events/7': () => [204, null] })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete Midnight Ragas Live' }))
    await user.click(screen.getByRole('button', { name: 'Delete event' }))

    expect(await screen.findByText('Midnight Ragas Live deleted')).toBeInTheDocument()
  })
})
