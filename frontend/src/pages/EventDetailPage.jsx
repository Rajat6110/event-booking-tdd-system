import { m } from 'motion/react'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { bookEvent, getEvent } from '../api/events'
import BookingPanel from '../components/BookingPanel'
import Reveal from '../components/Reveal'
import { EmptyState, ErrorState } from '../components/States'
import { useAsync } from '../hooks/useAsync'
import { useNow } from '../hooks/useNow'
import { formatLongDate, formatTime } from '../lib/dates'
import { bookingBlockReason } from '../lib/eventStatus'
import { CATEGORY_LABELS, imageForEvent } from '../lib/images'
import { EASE_OUT } from '../lib/motion'
import { formatRupees } from '../lib/money'

const step = (i) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, delay: 0.35 + i * 0.08, ease: EASE_OUT },
})

// The ticket "prints" from the top, a check mark draws itself, then the
// details settle in one after another.
function Confirmation({ booking, onAgain }) {
  return (
    <m.section
      aria-labelledby="confirmed"
      className="booking-panel"
      initial={{ clipPath: 'inset(0 0 100% 0)', y: -12 }}
      animate={{ clipPath: 'inset(0 0 0% 0)', y: 0 }}
      transition={{ duration: 0.7, ease: EASE_OUT }}
    >
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden="true">
          <circle cx="20" cy="20" r="20" fill="#e2f3ea" />
          <m.path
            d="M12 20.5l5.5 5.5L28.5 15"
            fill="none"
            stroke="var(--color-success)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, delay: 0.45, ease: EASE_OUT }}
          />
        </svg>
        <p className="status status-confirmed">Confirmed</p>
      </div>
      <h2 id="confirmed" className="mt-3 font-display text-4xl font-extrabold" tabIndex={-1} ref={(el) => el?.focus()}>
        You’re going.
      </h2>
      <m.p className="mt-2 text-muted" {...step(0)}>
        {booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`} for {booking.event.name}.
      </m.p>
      <div className="perforation my-5" style={{ marginInline: -10 }} aria-hidden="true" />
      <m.dl className="grid grid-cols-2 gap-y-2 text-sm" {...step(1)}>
        <dt className="text-muted">Booking number</dt>
        <dd className="tabular text-right font-semibold">#{booking.id}</dd>
        <dt className="text-muted">Total paid</dt>
        <dd className="tabular text-right font-semibold">{formatRupees(booking.total_price)}</dd>
      </m.dl>
      <m.div className="mt-6 grid gap-2" {...step(2)}>
        <Link to="/bookings" className="btn-primary">
          View my bookings
        </Link>
        <button type="button" className="btn-ghost" onClick={onAgain}>
          Book more tickets
        </button>
      </m.div>
    </m.section>
  )
}

function Detail({ label, children }) {
  return (
    <div className="border-t border-line py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-medium">{children}</dd>
    </div>
  )
}

export default function EventDetailPage() {
  const { id } = useParams()
  const event = useAsync(() => getEvent(id), id)
  const now = useNow()
  const [booking, setBooking] = useState(null)
  const { setData } = event

  const book = useCallback(
    async (tickets) => {
      try {
        const result = await bookEvent(id, tickets)
        setData(result.event)
        setBooking(result)
      } catch (err) {
        // Seats or start time may have changed since the page loaded: refresh quietly.
        if (err.status === 409) getEvent(id).then(setData, () => {})
        throw err
      }
    },
    [id, setData],
  )

  if (event.status === 'loading' && !event.data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6" role="status" aria-label="Loading event">
        <div className="skeleton aspect-[21/9] w-full" />
        <div className="mt-8 skeleton h-14 w-2/3" />
      </main>
    )
  }
  if (event.status === 'error') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        {/* 404: no such event. 422: the id in the address is not a number. */}
        {event.error.status === 404 || event.error.status === 422 ? (
          <EmptyState title="Event not found" action={<Link to="/" className="btn-primary">Browse events</Link>}>
            It may have been removed by the organiser.
          </EmptyState>
        ) : (
          <ErrorState error={event.error} onRetry={event.reload} />
        )}
      </main>
    )
  }

  const e = event.data
  const blocked = bookingBlockReason(e, now)

  return (
    <main className="fade-in pb-28 lg:pb-16">
      <div className="mx-auto max-w-7xl px-0 sm:px-6 sm:pt-6">
        <div className="relative aspect-[16/10] overflow-hidden bg-ink sm:aspect-[21/8] sm:rounded-[6px]">
          <img
            src={imageForEvent(e)}
            alt=""
            fetchPriority="high"
            className="h-full w-full object-cover"
            style={{ viewTransitionName: `event-${e.id}` }}
          />
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-8 sm:px-6 lg:grid-cols-[1fr_380px]">
        <div>
          <Link to="/" viewTransition className="text-sm font-medium text-muted hover:text-ink">
            ← All events
          </Link>
          <h1 className="mt-3 font-display text-5xl leading-[0.95] font-black sm:text-6xl">{e.name}</h1>
          <Reveal as="dl" className="mt-8 grid sm:grid-cols-2 sm:gap-x-8" delay={0.1}>
            <Detail label="When">
              {formatLongDate(e.starts_at)}, {formatTime(e.starts_at)}
            </Detail>
            <Detail label="Where">{e.venue}</Detail>
            <Detail label="Category">{CATEGORY_LABELS[e.category] ?? e.category}</Detail>
            <Detail label="Seats left">
              <span className={`tabular ${e.seats_available === 0 ? 'text-velvet' : ''}`}>{e.seats_available}</span>
            </Detail>
            <Detail label="Event code">
              <span className="tabular">{e.event_code}</span>
            </Detail>
            <Detail label="Ticket price">
              <span className="tabular">{formatRupees(e.ticket_price)}</span>
            </Detail>
          </Reveal>
          <p className="mt-6 max-w-prose text-sm text-muted">
            Tickets are general admission. You can cancel a booking from My bookings any time before the event starts.
          </p>
        </div>

        <aside id="book" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
          {booking ? (
            <Confirmation booking={booking} onAgain={() => setBooking(null)} />
          ) : (
            <BookingPanel event={e} now={now} onBook={book} />
          )}
        </aside>
      </div>

      {!booking && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-4 border-t border-line bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mr-auto">
            <p className="text-xs text-muted">Per ticket</p>
            <p className="tabular font-semibold">{formatRupees(e.ticket_price)}</p>
          </div>
          {blocked ? (
            <button type="button" disabled className="btn-primary">
              {blocked}
            </button>
          ) : (
            <a href="#book" className="btn-primary">
              Choose tickets
            </a>
          )}
        </div>
      )}
    </main>
  )
}
