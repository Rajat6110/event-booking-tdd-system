import { expect, test } from '@playwright/test'

const ADMIN = { email: 'admin@e2e.test.in', password: 'admin-pass-123' }
const unique = Date.now()
const FAN = { name: 'Meera Iyer', email: `meera${unique}@e2e.test.in`, password: 'meera-pass-123' }

async function logIn(page, { email, password }) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('link', { name: 'My bookings' })).toBeVisible()
}

test('the intro plays once per browser session and never blocks the login form', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByTestId('intro')).toBeAttached()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByTestId('intro')).toHaveCount(0, { timeout: 5000 })

  await page.reload()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByTestId('intro')).toHaveCount(0)
})

test('a new fan registers, books tickets and cancels them', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel('Name').fill(FAN.name)
  await page.getByLabel('Email').fill(FAN.email)
  await page.getByLabel('Password').fill(FAN.password)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'What’s on' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sold out' }).first()).toBeDisabled()

  await page.getByRole('link', { name: 'Midnight Ragas Live' }).first().click()
  await page.getByRole('button', { name: 'Add a ticket' }).click()
  await expect(page.getByTestId('booking-total')).toHaveText('₹2,998')
  await page.getByRole('button', { name: 'Book 2 tickets' }).click()
  await expect(page.getByRole('heading', { name: 'You’re going.' })).toBeVisible()

  await page.getByRole('link', { name: 'View my bookings' }).click()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(page.getByText('Booking cancelled. 2 seats were released.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0)
})

test('search narrows the events through the backend', async ({ page }) => {
  await logIn(page, ADMIN)
  await page.getByLabel('Venue or city').fill('mumbai')
  await page.getByRole('button', { name: 'Sports' }).click()
  await expect(page.getByText('1 event, soonest first')).toBeVisible()
  await expect(page.locator('article h3')).toHaveText(['Mumbai Mavericks vs Chennai Chargers'])
})

test('an admin creates an event, adds seats and cannot delete an event with bookings', async ({ page }) => {
  // A booking on the first demo event, made through the API as a fan.
  const login = await page.request.post('/api/auth/register', { data: { name: 'Kabir Shah', email: `kabir${unique}@e2e.test.in`, password: 'kabir-pass-123' } })
  expect(login.ok()).toBeTruthy()
  const token = (await (await page.request.post('/api/auth/login', { data: { email: `kabir${unique}@e2e.test.in`, password: 'kabir-pass-123' } })).json()).access_token
  const events = await (await page.request.get('/api/events', { headers: { Authorization: `Bearer ${token}` } })).json()
  const booked = events.find((e) => e.event_code === 'SUFI27')
  await page.request.post(`/api/events/${booked.id}/book`, { headers: { Authorization: `Bearer ${token}` }, data: { tickets: 1 } })

  await logIn(page, ADMIN)
  await page.getByRole('link', { name: 'Admin' }).click()
  await page.getByLabel('Event code').fill(`E2E${unique % 100000}`)
  await page.getByLabel('Name', { exact: true }).fill('Carnatic Dawn')
  await page.getByLabel('Venue', { exact: true }).fill('Music Academy, Chennai')
  await page.getByLabel('Starts at').fill(`${new Date().getFullYear() + 1}-02-14T06:30`)
  await page.getByLabel('Ticket price (₹)').fill('999')
  await page.getByLabel('Seats', { exact: true }).fill('150')
  await page.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByText('Carnatic Dawn created')).toBeVisible()

  await page.getByRole('button', { name: 'Add seats to Carnatic Dawn' }).click()
  await page.getByLabel('Seats to add').fill('50')
  await page.getByRole('dialog').getByRole('button', { name: 'Add seats' }).click()
  await expect(page.getByRole('row', { name: /Carnatic Dawn/ })).toContainText('200')

  await page.getByRole('button', { name: `Delete ${booked.name}` }).click()
  await page.getByRole('button', { name: 'Delete event' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Event has confirmed bookings and cannot be deleted')
})

test('a normal user is kept out of the admin page', async ({ page }) => {
  await logIn(page, FAN)
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/$/)
})

test('an expired session sends the user to log in with a note', async ({ page }) => {
  await logIn(page, FAN)
  await page.route('**/api/bookings/me', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{"detail":"Could not validate credentials"}' }),
  )
  await page.getByRole('link', { name: 'My bookings' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('Your session expired. Log in again to continue.')).toBeVisible()
})
