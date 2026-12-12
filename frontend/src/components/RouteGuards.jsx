import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../context/AuthContext'

function SessionCheck() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-muted" role="status">
      Checking your session…
    </div>
  )
}

// Logged-out visitors go to /login, which sends them back here afterwards.
export function ProtectedRoute({ children }) {
  const { user, status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <SessionCheck />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

// The backend refuses admin calls from normal users with 403; this keeps them
// from reaching the page at all.
export function AdminRoute({ children }) {
  const { user, status } = useAuth()
  if (status === 'loading') return <SessionCheck />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return children
}
