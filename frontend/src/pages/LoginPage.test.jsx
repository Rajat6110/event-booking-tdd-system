import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { normalUser, renderWithAuth } from '../test/render'
import LoginPage from './LoginPage'
import RegisterPage from './RegisterPage'

const home = <Route key="home" path="/" element={<p>Discover page</p>} />

describe('LoginPage', () => {
  it('asks for both fields before calling the API', async () => {
    const user = userEvent.setup()
    const login = vi.fn()
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login', auth: { login } })

    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password')
    expect(login).not.toHaveBeenCalled()
  })

  it('shows the backend message for a wrong password', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockRejectedValue(new ApiError(401, 'Incorrect email or password'))
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login', auth: { login } })

    await user.type(screen.getByLabelText('Email'), ' asha@example.com ')
    await user.type(screen.getByLabelText('Password'), 'wrong-pass')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
    expect(login).toHaveBeenCalledWith('asha@example.com', 'wrong-pass')
  })

  it('shows why the user was logged out', () => {
    renderWithAuth(<LoginPage />, { route: '/login', path: '/login', auth: { notice: 'Your session expired. Log in again to continue.' } })

    expect(screen.getByText('Your session expired. Log in again to continue.')).toBeInTheDocument()
  })

  it('sends a logged-in user on to Discover', () => {
    renderWithAuth(<LoginPage />, { user: normalUser, route: '/login', path: '/login', extraRoutes: [home] })

    expect(screen.getByText('Discover page')).toBeInTheDocument()
  })
})

describe('RegisterPage', () => {
  it('checks the fields with the same rules as the backend', async () => {
    const user = userEvent.setup()
    const register = vi.fn()
    renderWithAuth(<RegisterPage />, { route: '/register', path: '/register', auth: { register } })

    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Enter your name')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument()
    expect(register).not.toHaveBeenCalled()
  })

  it('shows a taken email from the backend', async () => {
    const user = userEvent.setup()
    const register = vi.fn().mockRejectedValue(new ApiError(409, 'Email is already registered'))
    renderWithAuth(<RegisterPage />, { route: '/register', path: '/register', auth: { register } })

    await user.type(screen.getByLabelText('Name'), 'Asha Rao')
    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.type(screen.getByLabelText('Password'), 'asha-pass-123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered')
    expect(register).toHaveBeenCalledWith('Asha Rao', 'asha@example.com', 'asha-pass-123')
  })
})
