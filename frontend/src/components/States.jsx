// Loading, empty and error states shared by every page.

export function CardSkeletons({ count = 6 }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading events">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-[6px] bg-card">
          <div className="skeleton aspect-[16/10] rounded-b-none" />
          <div className="space-y-3 p-5">
            <div className="skeleton h-5 w-3/4" />
            <div className="skeleton h-4 w-1/2" />
          </div>
          <div className="flex items-center gap-4 border-t-2 border-dashed border-line p-5">
            <div className="skeleton h-10 w-16" />
            <div className="skeleton ml-auto h-11 w-20" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function RowSkeletons({ count = 3 }) {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton h-36" />
      ))}
    </div>
  )
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="rounded-[6px] border-2 border-dashed border-line px-6 py-14 text-center">
      <h2 className="font-display text-3xl font-extrabold">{title}</h2>
      {children && <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-[6px] bg-card px-6 py-12 text-center shadow-sm">
      <h2 className="font-display text-3xl font-extrabold">Couldn’t load this</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">{error?.message ?? 'Something went wrong.'}</p>
      {onRetry && (
        <button type="button" className="btn-outline mt-6" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
