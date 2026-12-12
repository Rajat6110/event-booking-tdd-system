import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <main className="mx-auto grid min-h-[60vh] max-w-xl place-content-center px-4 text-center">
      <p className="font-display text-9xl font-black text-line">404</p>
      <h1 className="mt-2 font-display text-4xl font-extrabold">This page doesn’t exist</h1>
      <p className="mt-2 text-muted">The link may be old or mistyped.</p>
      <Link to="/" className="btn-primary mx-auto mt-6">
        Browse events
      </Link>
    </main>
  )
}
