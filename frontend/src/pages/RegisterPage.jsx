import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import FormField from '../components/FormField'
import { useAuth } from '../context/AuthContext'
import AuthLayout from './AuthLayout'

const MIN_PASSWORD = 8 // same rule as the backend

function check({ name, email, password }) {
  const errors = {}
  if (!name.trim()) errors.name = 'Enter your name'
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = 'Enter a valid email address'
  if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters`
  return errors
}

export default function RegisterPage() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    const found = check(form)
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await register(form.name.trim(), form.email.trim(), form.password)
      navigate('/', { replace: true, viewTransition: true })
    } catch (err) {
      setErrors(err.fieldErrors ?? {})
      setFormError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout image="/images/theatre-2.webp" heading="Create account">
      <p className="mt-2 text-muted">
        Already have one?{' '}
        <Link to="/login" viewTransition className="font-semibold text-ink underline decoration-marigold decoration-2 underline-offset-4">
          Log in
        </Link>
      </p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <FormField label="Name" autoComplete="name" value={form.name} onChange={update('name')} error={errors.name} />
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={update('email')}
          error={errors.email}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update('password')}
          error={errors.password}
          hint={`At least ${MIN_PASSWORD} characters`}
        />
        {formError && (
          <p role="alert" className="alert-error">
            {formError}
          </p>
        )}
        <button type="submit" className="btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  )
}
