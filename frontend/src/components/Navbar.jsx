import { Link, NavLink, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext'

const linkClass = ({ isActive }) =>
  `nav-link whitespace-nowrap rounded-md px-2 py-2 text-sm font-medium sm:px-3 ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { viewTransition: true })
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-3 sm:gap-2 sm:px-6">
        <Link to="/" viewTransition className="mr-auto flex items-center gap-2 font-display text-2xl font-extrabold text-ink">
          <span aria-hidden="true" className="brand-mark" />
          Stub
        </Link>
        <NavLink viewTransition to="/" end className={linkClass}>
          Discover
        </NavLink>
        <NavLink viewTransition to="/bookings" className={linkClass}>
          My bookings
        </NavLink>
        {user?.role === 'admin' && (
          <NavLink viewTransition to="/admin" className={linkClass}>
            Admin
          </NavLink>
        )}
        {user && (
          <div className="ml-1 flex items-center gap-3 border-l border-line pl-1 sm:ml-2 sm:pl-4">
            <span className="hidden text-sm text-muted md:inline">{user.name}</span>
            <button type="button" onClick={handleLogout} className="btn-ghost whitespace-nowrap px-2 text-sm">
              Log out
            </button>
          </div>
        )}
      </nav>
    </header>
  )
}
