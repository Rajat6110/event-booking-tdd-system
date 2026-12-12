import { LazyMotion, MotionConfig } from 'motion/react'
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router'
import Intro from './components/Intro'
import Navbar from './components/Navbar'
import { AdminRoute, ProtectedRoute } from './components/RouteGuards'
import { AuthProvider } from './context/AuthContext'
import AdminPage from './pages/AdminPage'
import DiscoverPage from './pages/DiscoverPage'
import EventDetailPage from './pages/EventDetailPage'
import LoginPage from './pages/LoginPage'
import MyBookingsPage from './pages/MyBookingsPage'
import NotFoundPage from './pages/NotFoundPage'
import RegisterPage from './pages/RegisterPage'

function AppShell() {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Navbar />
      <Outlet />
    </>
  )
}

const loadMotionFeatures = () => import('./lib/motionFeatures').then((mod) => mod.default)

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { path: '/', element: <DiscoverPage /> },
      { path: '/events/:id', element: <EventDetailPage /> },
      { path: '/bookings', element: <MyBookingsPage /> },
      { path: '/admin', element: <AdminRoute><AdminPage /></AdminRoute> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <Intro>
            <RouterProvider router={router} />
          </Intro>
        </AuthProvider>
      </MotionConfig>
    </LazyMotion>
  )
}
