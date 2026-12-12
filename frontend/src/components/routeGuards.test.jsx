import { screen } from '@testing-library/react'
import { Route } from 'react-router'
import { describe, expect, it } from 'vitest'
import { adminUser, normalUser, renderWithAuth } from '../test/render'
import { AdminRoute, ProtectedRoute } from './RouteGuards'
import Navbar from './Navbar'

const home = <Route key="home" path="/" element={<p>Discover page</p>} />
const login = <Route key="login" path="/login" element={<p>Login page</p>} />

describe('admin access', () => {
  it('hides the Admin link from normal users', () => {
    renderWithAuth(<Navbar />, { user: normalUser })

    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'My bookings' })).toBeInTheDocument()
  })

  it('shows the Admin link to admins', () => {
    renderWithAuth(<Navbar />, { user: adminUser })

    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument()
  })

  it('sends a normal user who opens /admin back to Discover', () => {
    renderWithAuth(
      <AdminRoute>
        <p>Admin dashboard</p>
      </AdminRoute>,
      { user: normalUser, route: '/admin', path: '/admin', extraRoutes: [home] },
    )

    expect(screen.queryByText('Admin dashboard')).not.toBeInTheDocument()
    expect(screen.getByText('Discover page')).toBeInTheDocument()
  })

  it('lets an admin open /admin', () => {
    renderWithAuth(
      <AdminRoute>
        <p>Admin dashboard</p>
      </AdminRoute>,
      { user: adminUser, route: '/admin', path: '/admin', extraRoutes: [home] },
    )

    expect(screen.getByText('Admin dashboard')).toBeInTheDocument()
  })
})

describe('login required', () => {
  it('sends a logged-out visitor to the login page', () => {
    renderWithAuth(
      <ProtectedRoute>
        <p>My bookings</p>
      </ProtectedRoute>,
      { user: null, route: '/bookings', path: '/bookings', extraRoutes: [login] },
    )

    expect(screen.getByText('Login page')).toBeInTheDocument()
  })
})
