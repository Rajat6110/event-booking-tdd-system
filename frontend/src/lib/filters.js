import { endOfLocalDay, startOfLocalDay } from './dates'

export const EMPTY_FILTERS = { name: '', venue: '', category: '', date_from: '', date_to: '', min_price: '', max_price: '' }

export const hasFilters = (f) => Object.values(f).some((v) => v !== '')

// Catches the mistakes the backend would answer with 422, before sending.
export function filterProblem(f) {
  if (f.date_from && f.date_to && f.date_from > f.date_to) return 'The “from” date must be on or before the “to” date.'
  for (const key of ['min_price', 'max_price']) {
    if (f[key] !== '' && !(Number(f[key]) >= 0)) return 'Prices must be zero or more.'
  }
  if (f.min_price !== '' && f.max_price !== '' && Number(f.min_price) > Number(f.max_price)) {
    return 'The minimum price must not be above the maximum.'
  }
  return null
}

// Form values to /events/search query parameters. Empty values are dropped by
// the API client; dates become whole local days with a time zone offset.
export function toSearchParams(f) {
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
