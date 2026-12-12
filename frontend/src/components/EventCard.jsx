import { Link } from 'react-router'
import { dateParts } from '../lib/dates'
import { bookingBlockReason } from '../lib/eventStatus'
import { CATEGORY_LABELS, imageForEvent } from '../lib/images'
import { formatRupees } from '../lib/money'

export const FEW_SEATS = 20

// The signature element: an event as a paper ticket, with a perforated stub
// holding the date, price and the Book action.
export default function EventCard({ event, now = new Date(), index = 0 }) {
  const blocked = bookingBlockReason(event, now)
  const when = dateParts(event.starts_at)
  const fewLeft = !blocked && event.seats_available <= FEW_SEATS

  return (
    <article className="stub-card group reveal" style={{ '--i': index }}>
      <Link to={`/events/${event.id}`} viewTransition tabIndex={-1} aria-hidden="true" className="stub-media">
        <img
          src={imageForEvent(event)}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ viewTransitionName: `event-${event.id}` }}
        />
        <span className="chip-on-photo">{CATEGORY_LABELS[event.category] ?? event.category}</span>
      </Link>

      <div className="flex flex-1 flex-col gap-1 px-5 pt-4 pb-5">
        <h3 className="line-clamp-2 text-lg leading-snug font-semibold text-ink">
          <Link to={`/events/${event.id}`} viewTransition className="hover:underline">
            {event.name}
          </Link>
        </h3>
        <p className="truncate text-sm text-muted">{event.venue}</p>
      </div>

      <div className="perforation" aria-hidden="true" />

      <div className="flex items-center gap-4 px-5 py-4">
        <p className="stub-date" aria-label={`${when.weekday} ${when.day} ${when.month}, ${when.time}`}>
          <span className="stub-day">{when.day}</span>
          <span className="stub-month">
            {when.month}
            <span className="block text-muted">{when.time}</span>
          </span>
        </p>
        <div className="ml-auto text-right">
          <p className="tabular text-base font-semibold text-ink">{formatRupees(event.ticket_price)}</p>
          {fewLeft && <p className="text-xs font-semibold text-velvet">{event.seats_available} left</p>}
        </div>
        {blocked ? (
          <button type="button" disabled className="btn-primary">
            {blocked}
          </button>
        ) : (
          <Link to={`/events/${event.id}`} viewTransition className="btn-primary">
            Book
          </Link>
        )}
      </div>
    </article>
  )
}
