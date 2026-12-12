import { useState } from 'react'
import { Link } from 'react-router'
import { listEvents, searchEvents } from '../api/events'
import EventCard from '../components/EventCard'
import Filters, { EMPTY_FILTERS, filterProblem, hasFilters } from '../components/Filters'
import { CardSkeletons, EmptyState, ErrorState } from '../components/States'
import { useAsync } from '../hooks/useAsync'
import { useDebounced } from '../hooks/useDebounced'
import { endOfLocalDay, formatLongDate, formatTime, startOfLocalDay } from '../lib/dates'
import { imageForEvent } from '../lib/images'
import { formatRupees } from '../lib/money'

function toParams(f) {
  return {
    name: f.name.trim(),
    venue: f.venue.trim(),
    category: f.category,
    date_from: f.date_from && startOfLocalDay(f.date_from),
    date_to: f.date_to && endOfLocalDay(f.date_to),
    min_price: f.min_price,
    max_price: f.max_price,
  }
}

function Hero({ event }) {
  const image = event ? imageForEvent(event) : '/images/concert-2.webp'
  return (
    <section className="relative isolate overflow-hidden bg-ink text-paper">
      <img
        src={image}
        alt=""
        fetchPriority="high"
        className="hero-media absolute inset-0 -z-10 h-full w-full object-cover opacity-70"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/70 to-ink/10" />
      <div className="mx-auto max-w-7xl px-4 pt-20 pb-16 sm:px-6 lg:pt-28 lg:pb-24">
        {event ? (
          <>
            <p className="hero-meta text-sm font-semibold text-marigold">Up next</p>
            <h1 className="mt-3 max-w-3xl font-display text-6xl leading-[0.92] font-black sm:text-7xl lg:text-8xl">
              {event.name.split(' ').reduce((lines, word) => {
                const last = lines[lines.length - 1]
                if (last && (last + ' ' + word).length <= 14) lines[lines.length - 1] = `${last} ${word}`
                else lines.push(word)
                return lines
              }, []).map((line, i) => (
                <span key={i} className="hero-line">
                  <span style={{ '--i': i }}>{line}</span>
                </span>
              ))}
            </h1>
            <p className="hero-meta mt-5 text-lg text-paper/85">
              {formatLongDate(event.starts_at)}, {formatTime(event.starts_at)}
              <br />
              {event.venue}
            </p>
            <div className="hero-meta mt-8 flex flex-wrap items-center gap-4">
              <Link to={`/events/${event.id}`} viewTransition className="btn-primary btn-lg">
                Book from {formatRupees(event.ticket_price)}
              </Link>
              <span className="text-sm text-paper/70">{event.seats_available} seats left</span>
            </div>
          </>
        ) : (
          <h1 className="max-w-3xl font-display text-6xl leading-[0.92] font-black sm:text-7xl">
            <span className="hero-line"><span>Find your next</span></span>
            <span className="hero-line"><span style={{ '--i': 1 }}>night out.</span></span>
          </h1>
        )}
      </div>
    </section>
  )
}

export default function DiscoverPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const settled = useDebounced(filters, 300)
  const problem = filterProblem(settled)
  const key = JSON.stringify(settled)

  const featured = useAsync(() => listEvents(), [])
  const results = useAsync(
    () => (problem ? Promise.resolve(null) : searchEvents(toParams(settled))),
    [key],
  )
  const heroEvent = featured.data?.find((e) => e.seats_available > 0) ?? featured.data?.[0]
  const now = new Date()
  const count = results.data?.length ?? 0

  return (
    <>
      <Hero event={heroEvent} />
      <main id="main" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-4xl font-extrabold sm:text-5xl">What’s on</h2>
          {hasFilters(filters) && (
            <button type="button" className="btn-ghost" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </button>
          )}
        </div>

        <div className="mt-6">
          <Filters value={filters} onChange={setFilters} />
        </div>

        <div className="mt-8">
          {problem ? (
            <p role="alert" className="alert-error">{problem}</p>
          ) : results.status === 'loading' && !results.data ? (
            <CardSkeletons />
          ) : results.status === 'error' ? (
            <ErrorState error={results.error} onRetry={results.reload} />
          ) : count === 0 ? (
            <EmptyState
              title={hasFilters(settled) ? 'No events match' : 'No upcoming events yet'}
              action={
                hasFilters(settled) && (
                  <button type="button" className="btn-outline" onClick={() => setFilters(EMPTY_FILTERS)}>
                    Clear filters
                  </button>
                )
              }
            >
              {hasFilters(settled)
                ? 'Try a different name, city or date, or widen the price range.'
                : 'New events appear here as soon as they are announced.'}
            </EmptyState>
          ) : (
            <>
              <p className="mb-4 text-sm text-muted" aria-live="polite">
                {count === 1 ? '1 event' : `${count} events`}, soonest first
              </p>
              <div className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${results.status === 'loading' ? 'opacity-60' : ''}`}>
                {results.data.map((event, i) => (
                  <EventCard key={event.id} event={event} now={now} index={i} />
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </>
  )
}
