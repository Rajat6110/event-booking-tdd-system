import FormField from './FormField'

export const EMPTY_FILTERS = { name: '', venue: '', category: '', date_from: '', date_to: '', min_price: '', max_price: '' }

const CATEGORIES = [
  ['', 'All events'],
  ['concert', 'Concerts'],
  ['conference', 'Conferences'],
  ['sports', 'Sports'],
  ['theatre', 'Theatre'],
]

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

export const hasFilters = (f) => Object.values(f).some((v) => v !== '')

export default function Filters({ value, onChange }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value })

  return (
    <div className="space-y-5">
      <form role="search" onSubmit={(e) => e.preventDefault()} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Event name" type="search" placeholder="Try “ragas” or “summit”" value={value.name} onChange={set('name')} />
        <FormField label="Venue or city" type="search" placeholder="Try “Mumbai”" value={value.venue} onChange={set('venue')} />
      </form>

      <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
        {CATEGORIES.map(([key, label]) => (
          <button
            key={key || 'all'}
            type="button"
            className="chip"
            aria-pressed={value.category === key}
            onClick={() => onChange({ ...value, category: key })}
          >
            {label}
          </button>
        ))}
      </div>

      <details className="group rounded-[6px] bg-card px-4 py-3 shadow-sm" open={Boolean(value.date_from || value.date_to || value.min_price || value.max_price) || undefined}>
        <summary className="cursor-pointer text-sm font-semibold">Dates and price</summary>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <FormField label="From date" type="date" value={value.date_from} onChange={set('date_from')} />
          <FormField label="To date" type="date" value={value.date_to} onChange={set('date_to')} />
          <FormField label="Min price (₹)" type="number" min="0" inputMode="decimal" value={value.min_price} onChange={set('min_price')} />
          <FormField label="Max price (₹)" type="number" min="0" inputMode="decimal" value={value.max_price} onChange={set('max_price')} />
        </div>
      </details>
    </div>
  )
}
