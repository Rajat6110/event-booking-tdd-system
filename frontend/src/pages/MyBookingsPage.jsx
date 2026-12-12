import { AnimatePresence, m } from 'motion/react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { cancelBooking, myBookings } from '../api/bookings'
import BookingCard from '../components/BookingCard'
import { EmptyState, ErrorState, RowSkeletons } from '../components/States'
import Toast from '../components/Toast'
import { useAsync } from '../hooks/useAsync'
import { useNow } from '../hooks/useNow'
import { EASE_OUT } from '../lib/motion'

const VIEWS = [
  ['all', 'All'],
  ['confirmed', 'Confirmed'],
  ['cancelled', 'Cancelled'],
]

export default function MyBookingsPage() {
  const bookings = useAsync(myBookings)
  const [view, setView] = useState('all')
  const [toast, setToast] = useState(null)
  const clearToast = useCallback(() => setToast(null), [])
  const now = useNow()

  const cancel = async (booking) => {
    const updated = await cancelBooking(booking.id)
    bookings.setData((list) => list.map((b) => (b.id === updated.id ? updated : b)))
    setToast(`Booking cancelled. ${updated.tickets === 1 ? '1 seat was' : `${updated.tickets} seats were`} released.`)
  }

  const list = bookings.data ?? []
  const shown = view === 'all' ? list : list.filter((b) => b.status === view)

  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-5xl font-black">My bookings</h1>

      {bookings.status === 'loading' && !bookings.data ? (
        <div className="mt-8">
          <RowSkeletons />
        </div>
      ) : bookings.status === 'error' ? (
        <div className="mt-8">
          <ErrorState error={bookings.error} onRetry={bookings.reload} />
        </div>
      ) : list.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="No bookings yet" action={<Link to="/" className="btn-primary">Find an event</Link>}>
            When you book tickets they show up here, and you can cancel them until the event starts.
          </EmptyState>
        </div>
      ) : (
        <div className="fade-in">
          <div role="group" aria-label="Show" className="mt-6 flex gap-2">
            {VIEWS.map(([key, label]) => {
              const n = key === 'all' ? list.length : list.filter((b) => b.status === key).length
              return (
                <button key={key} type="button" className="chip" aria-pressed={view === key} onClick={() => setView(key)}>
                  {label} <span className="tabular ml-1 opacity-70">{n}</span>
                </button>
              )
            })}
          </div>
          {shown.length === 0 ? (
            <p className="mt-8 text-muted">No {view} bookings.</p>
          ) : (
            <ul className="mt-6 space-y-4">
              <AnimatePresence mode="popLayout" initial={false}>
                {shown.map((b, i) => (
                  <m.li
                    key={b.id}
                    layout
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}
                    transition={{ duration: 0.5, delay: Math.min(i, 4) * 0.06, ease: EASE_OUT, layout: { duration: 0.4, ease: EASE_OUT } }}
                  >
                    <BookingCard booking={b} now={now} onCancel={cancel} />
                  </m.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      )}
      <Toast message={toast} onDone={clearToast} />
    </main>
  )
}
