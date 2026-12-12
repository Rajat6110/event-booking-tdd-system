import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiRequest } from '../api/client'
import { mockApi } from '../test/api'
import { AuthProvider, useAuth } from './AuthContext'

const asha = { id: 2, name: 'Asha Rao', email: 'asha@example.com', role: 'user' }

function Probe() {
  const { user, status, notice, login, logout } = useAuth()
  return (
    <div>
      <p>status: {status}</p>
      <p>user: {user?.name ?? 'none'}</p>
      {notice && <p>{notice}</p>}
      <button type="button" onClick={() => login('asha@example.com', 'asha-pass-123')}>log in</button>
      <button type="button" onClick={() => logout()}>log out</button>
    </div>
  )
}

const renderProvider = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )

describe('AuthProvider', () => {
  it('starts logged out when no token is saved', () => {
    mockApi({})
    renderProvider()

    expect(screen.getByText('status: ready')).toBeInTheDocument()
    expect(screen.getByText('user: none')).toBeInTheDocument()
  })

  it('restores the session from a saved token', async () => {
    localStorage.setItem('stub.token', 'saved-token')
    const calls = mockApi({ 'GET /auth/me': () => [200, asha] })

    renderProvider()

    expect(screen.getByText('status: loading')).toBeInTheDocument()
    expect(await screen.findByText('user: Asha Rao')).toBeInTheDocument()
    expect(calls[0].headers.Authorization).toBe('Bearer saved-token')
  })

  it('drops a saved token the backend no longer accepts', async () => {
    localStorage.setItem('stub.token', 'expired-token')
    mockApi({ 'GET /auth/me': () => [401, { detail: 'Could not validate credentials' }] })

    renderProvider()

    expect(await screen.findByText('status: ready')).toBeInTheDocument()
    expect(screen.getByText('user: none')).toBeInTheDocument()
    expect(localStorage.getItem('stub.token')).toBeNull()
  })

  it('logs in, saves the token and logs out again', async () => {
    const user = userEvent.setup()
    mockApi({ 'POST /auth/login': () => [200, { access_token: 'new-token', token_type: 'bearer', user: asha }] })
    renderProvider()

    await user.click(screen.getByRole('button', { name: 'log in' }))
    expect(await screen.findByText('user: Asha Rao')).toBeInTheDocument()
    expect(localStorage.getItem('stub.token')).toBe('new-token')

    await user.click(screen.getByRole('button', { name: 'log out' }))
    expect(screen.getByText('user: none')).toBeInTheDocument()
    expect(localStorage.getItem('stub.token')).toBeNull()
  })

  it('logs out with a notice when a request comes back 401', async () => {
    localStorage.setItem('stub.token', 'saved-token')
    mockApi({
      'GET /auth/me': () => [200, asha],
      'GET /bookings/me': () => [401, { detail: 'Could not validate credentials' }],
    })
    renderProvider()
    await screen.findByText('user: Asha Rao')

    await act(() => apiRequest('/bookings/me').catch(() => {}))

    await waitFor(() => expect(screen.getByText('user: none')).toBeInTheDocument())
    expect(screen.getByText('Your session expired. Log in again to continue.')).toBeInTheDocument()
  })
})
