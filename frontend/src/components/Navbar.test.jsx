import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import NotFoundPage from '../pages/NotFoundPage'
import { normalUser, renderWithAuth } from '../test/render'
import Navbar from './Navbar'

describe('Navbar', () => {
  it('logs out and goes to the login page', async () => {
    const user = userEvent.setup()
    const logout = vi.fn()
    renderWithAuth(<Navbar />, {
      user: normalUser,
      auth: { logout },
      extraRoutes: [<Route key="login" path="/login" element={<p>Login page</p>} />],
      path: '/',
    })

    expect(screen.getByText('Asha Rao')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log out' }))

    expect(logout).toHaveBeenCalledOnce()
    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })
})

describe('NotFoundPage', () => {
  it('points back to the events', () => {
    renderWithAuth(<NotFoundPage />, { user: normalUser })

    expect(screen.getByRole('heading', { name: 'This page doesn’t exist' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/')
  })
})
