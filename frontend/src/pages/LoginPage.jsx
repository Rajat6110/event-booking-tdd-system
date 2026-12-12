import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import FormField from '../components/FormField'
import { useAuth } from '../context/AuthContext'
import AuthLayout from './AuthLayout'

export default function LoginPage() {
  const { user, login, notice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    if (!form.email.trim() || !form.password) {
      setError('Enter your email and password')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await login(form.email.trim(), form.password)
      navigate(location.state?.from ?? '/', { replace: true, viewTransition: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout image="/images/concert-1.webp" heading="Log in">
      <p className="mt-2 text-muted">
        New here?{' '}
        <Link to="/register" viewTransition className="font-semibold text-ink underline decoration-marigold decoration-2 underline-offset-4">
          Create an account
        </Link>
      </p>
      {notice && <p className="alert-info mt-6">{notice}</p>}
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <FormField label="Email" type="email" autoComplete="email" value={form.email} onChange={update('email')} />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={update('password')}
        />
        {error && (
          <p role="alert" className="alert-error">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthLayout>
  )
}
