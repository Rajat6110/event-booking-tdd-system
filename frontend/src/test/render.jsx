// Test helper: render a component inside a router with a chosen logged-in user.
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthContext } from '../context/AuthContext'

export function renderWithAuth(ui, { user = null, route = '/', path = '*', extraRoutes = null, auth: overrides = {} } = {}) {
  const auth = {
    user,
    status: 'ready',
    login: async () => {},
    register: async () => {},
    logout: () => {},
    ...overrides,
  }
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          {extraRoutes}
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

export const normalUser = { id: 2, name: 'Asha Rao', email: 'asha@example.com', role: 'user' }
export const adminUser = { id: 1, name: 'Ravi Menon', email: 'ravi@example.com', role: 'admin' }
