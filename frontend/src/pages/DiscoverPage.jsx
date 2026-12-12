import { useState } from 'react'
import { Link } from 'react-router'
import { listEvents, searchEvents } from '../api/events'
import EventGrid from '../components/EventGrid'
import Reveal from '../components/Reveal'
import Filters from '../components/Filters'
import { CardSkeletons, EmptyState, ErrorState } from '../components/States'
import { useAsync } from '../hooks/useAsync'
import { useDebounced } from '../hooks/useDebounced'
import { useNow } from '../hooks/useNow'
import { formatLongDate, formatTime } from '../lib/dates'
import { EMPTY_FILTERS, filterProblem, hasFilters, toSearchParams } from '../lib/filters'
import { imageForEvent } from '../lib/images'
import { formatRupees } from '../lib/money'

function Hero({ event, loading }) {
  const image = event ? imageForEvent(event) : '/images/concert-2.webp'
  return (
    <section className="relative isolate flex min-h-[460px] items-center overflow-hidden bg-ink text-paper lg:min-h-[560px]">
      <img
        src={image}
        alt=""
        fetchPriority="high"
        className="hero-media absolute inset-0 -z-10 h-full w-full object-cover opacity-70"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/70 to-ink/10" />
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        {loading ? null : event ? (
          <>
            <p className="hero-meta text-sm font-semibold text-marigold">Up next</p>
            {/* aria-label: the split lines would otherwise read as "RagasLive" */}
            <h1 aria-label={event.name} className="mt-3 max-w-3xl font-display text-6xl leading-[0.92] font-black sm:text-7xl lg:text-8xl">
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
          <h1 aria-label="Find your next night out." className="max-w-3xl font-display text-6xl leading-[0.92] font-black sm:text-7xl">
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

  const featured = useAsync(listEvents)
  const results = useAsync(() => (problem ? Promise.resolve(null) : searchEvents(toSearchParams(settled))), key)
  const heroEvent = featured.data?.find((e) => e.seats_available > 0) ?? featured.data?.[0]
  const now = useNow()
  const count = results.data?.length ?? 0

  return (
    <>
      <Hero event={heroEvent} loading={featured.status === 'loading'} />
      <main id="main" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-4xl font-extrabold sm:text-5xl">What’s on</h2>
          {hasFilters(filters) && (
            <button type="button" className="btn-ghost" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </button>
          )}
        </Reveal>

        <Reveal className="mt-6" delay={0.08}>
          <Filters value={filters} onChange={setFilters} />
        </Reveal>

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
            <div className="fade-in">
              <p className="mb-4 text-sm text-muted" aria-live="polite">
                {count === 1 ? '1 event' : `${count} events`}, soonest first
              </p>
              <EventGrid events={results.data} now={now} dimmed={results.status === 'loading'} />
            </div>
          )}
        </div>
      </main>
    </>
  )
}
