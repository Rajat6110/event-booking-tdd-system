import { useCallback, useState } from 'react'
import { addSeats, createEvent, deleteEvent, listEvents, updateEvent } from '../api/events'
import FormField from '../components/FormField'
import Modal from '../components/Modal'
import { EmptyState, ErrorState, RowSkeletons } from '../components/States'
import Toast from '../components/Toast'
import { useAsync } from '../hooks/useAsync'
import { formatLongDate, formatTime, fromLocalInput, toLocalInput } from '../lib/dates'
import { CATEGORY_LABELS } from '../lib/images'
import { formatRupees } from '../lib/money'

const BLANK = { event_code: '', name: '', venue: '', category: 'concert', starts_at: '', ticket_price: '', seats_available: '' }

const fromEvent = (e) => ({
  event_code: e.event_code,
  name: e.name,
  venue: e.venue,
  category: e.category,
  starts_at: toLocalInput(e.starts_at),
  ticket_price: String(e.ticket_price),
  seats_available: String(e.seats_available),
})

// The same rules as the backend's EventCreate schema, checked before sending.
export function validateEvent(f, now = new Date()) {
  const errors = {}
  if (!f.event_code.trim()) errors.event_code = 'Enter an event code'
  else if (f.event_code.trim().length > 20) errors.event_code = 'Use 20 characters or fewer'
  if (!f.name.trim()) errors.name = 'Enter the event name'
  if (!f.venue.trim()) errors.venue = 'Enter the venue'
  if (!f.starts_at) errors.starts_at = 'Choose a start date and time'
  else if (new Date(f.starts_at) <= now) errors.starts_at = 'Event must start in the future'
  if (!/^\d+(\.\d{1,2})?$/.test(f.ticket_price.trim())) errors.ticket_price = 'Enter a price of zero or more, up to 2 decimals'
  if (!/^\d+$/.test(f.seats_available.trim())) errors.seats_available = 'Enter a whole number of seats, zero or more'
  return errors
}

const toPayload = (f) => ({
  event_code: f.event_code.trim(),
  name: f.name.trim(),
  venue: f.venue.trim(),
  category: f.category,
  starts_at: fromLocalInput(f.starts_at),
  ticket_price: f.ticket_price.trim(),
  seats_available: Number(f.seats_available),
})

function EventForm({ editing, onSaved, onCancelEdit }) {
  const [form, setForm] = useState(editing ? fromEvent(editing) : BLANK)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    const found = validateEvent(form)
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const saved = editing ? await updateEvent(editing.id, toPayload(form)) : await createEvent(toPayload(form))
      onSaved(saved, Boolean(editing))
      if (!editing) setForm(BLANK)
    } catch (err) {
      setErrors(err.fieldErrors ?? {})
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="booking-panel space-y-4" aria-labelledby="event-form-title">
      <h2 id="event-form-title" className="font-display text-3xl font-extrabold">
        {editing ? 'Edit event' : 'New event'}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Event code" value={form.event_code} onChange={set('event_code')} error={errors.event_code} hint="Unique, e.g. RAGAS27" />
        <FormField label="Category" as="select" value={form.category} onChange={set('category')} error={errors.category}>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </FormField>
      </div>
      <FormField label="Name" value={form.name} onChange={set('name')} error={errors.name} />
      <FormField label="Venue" value={form.venue} onChange={set('venue')} error={errors.venue} hint="Venue and city" />
      <FormField label="Starts at" type="datetime-local" value={form.starts_at} onChange={set('starts_at')} error={errors.starts_at} />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Ticket price (₹)" inputMode="decimal" value={form.ticket_price} onChange={set('ticket_price')} error={errors.ticket_price} />
        <FormField label="Seats" inputMode="numeric" value={form.seats_available} onChange={set('seats_available')} error={errors.seats_available} />
      </div>
      {formError && (
        <p role="alert" className="alert-error">
          {formError}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={busy}>
          {busy ? 'Saving…' : editing ? 'Save changes' : 'Create event'}
        </button>
        {editing && (
          <button type="button" className="btn-ghost" onClick={onCancelEdit}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

function AddSeatsDialog({ event, onDone, onClose }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!/^\d+$/.test(value.trim()) || Number(value) < 1) {
      setError('Enter a whole number of seats, 1 or more')
      return
    }
    setBusy(true)
    try {
      onDone(await addSeats(event.id, Number(value)), Number(value))
    } catch (err) {
      setError(err.fieldErrors?.seats ?? err.message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Add seats" onClose={onClose}>
      <p className="text-sm text-muted">
        {event.name} has {event.seats_available} seats left.
      </p>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <FormField label="Seats to add" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} error={error} />
        <div className="flex justify-end gap-2">
          <button type="button" data-close className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add seats'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function DeleteDialog({ event, onDone, onClose }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const confirm = async () => {
    setBusy(true)
    try {
      await deleteEvent(event.id)
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Delete this event?" onClose={onClose}>
      <p className="text-muted">
        {event.name} will be removed for everyone. Events with confirmed bookings cannot be deleted.
      </p>
      {error && (
        <p role="alert" className="alert-error mt-4">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose}>
          Keep event
        </button>
        <button type="button" className="btn-danger" onClick={confirm} disabled={busy || Boolean(error)}>
          {busy ? 'Deleting…' : 'Delete event'}
        </button>
      </div>
    </Modal>
  )
}

export default function AdminPage() {
  const events = useAsync(() => listEvents(), [])
  const [editing, setEditing] = useState(null)
  const [dialog, setDialog] = useState(null) // { kind: 'seats' | 'delete', event }
  const [toast, setToast] = useState(null)
  const clearToast = useCallback(() => setToast(null), [])
  const closeDialog = useCallback(() => setDialog(null), [])

  const replace = (saved) =>
    events.setData((list) =>
      [...list.filter((e) => e.id !== saved.id), saved].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)),
    )

  const saved = (event, wasEdit) => {
    replace(event)
    setEditing(null)
    setToast(wasEdit ? 'Changes saved' : `${event.name} created`)
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-5xl font-black">Manage events</h1>
      <p className="mt-2 text-muted">Upcoming events, soonest first.</p>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_400px]">
        <section aria-label="Upcoming events" className="min-w-0">
          {events.status === 'loading' && !events.data ? (
            <RowSkeletons />
          ) : events.status === 'error' ? (
            <ErrorState error={events.error} onRetry={events.reload} />
          ) : events.data.length === 0 ? (
            <EmptyState title="No upcoming events">Create the first one with the form.</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-[6px] bg-card shadow-sm">
              <table className="data-table w-full min-w-[640px] text-sm">
                <thead>
                  <tr>
                    <th scope="col">Event</th>
                    <th scope="col">When</th>
                    <th scope="col" className="text-right">Price</th>
                    <th scope="col" className="text-right">Seats</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {events.data.map((e) => (
                    <tr key={e.id} className={editing?.id === e.id ? 'bg-marigold/10' : ''}>
                      <td>
                        <p className="font-semibold">{e.name}</p>
                        <p className="text-xs text-muted">
                          {e.event_code}, {e.venue}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">
                        {formatLongDate(e.starts_at)}
                        <span className="block text-xs text-muted">{formatTime(e.starts_at)}</span>
                      </td>
                      <td className="tabular text-right">{formatRupees(e.ticket_price)}</td>
                      <td className={`tabular text-right ${e.seats_available === 0 ? 'font-semibold text-velvet' : ''}`}>
                        {e.seats_available}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button type="button" className="btn-ghost" onClick={() => setEditing(e)} aria-label={`Edit ${e.name}`}>
                            Edit
                          </button>
                          <button type="button" className="btn-ghost" onClick={() => setDialog({ kind: 'seats', event: e })} aria-label={`Add seats to ${e.name}`}>
                            Add seats
                          </button>
                          <button type="button" className="btn-ghost text-velvet" onClick={() => setDialog({ kind: 'delete', event: e })} aria-label={`Delete ${e.name}`}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="lg:sticky lg:top-24">
          <EventForm key={editing?.id ?? 'new'} editing={editing} onSaved={saved} onCancelEdit={() => setEditing(null)} />
        </aside>
      </div>

      {dialog?.kind === 'seats' && (
        <AddSeatsDialog
          event={dialog.event}
          onClose={closeDialog}
          onDone={(event, added) => {
            replace(event)
            setDialog(null)
            setToast(`Added ${added} ${added === 1 ? 'seat' : 'seats'} to ${event.name}`)
          }}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          event={dialog.event}
          onClose={closeDialog}
          onDone={() => {
            events.setData((list) => list.filter((e) => e.id !== dialog.event.id))
            if (editing?.id === dialog.event.id) setEditing(null)
            setDialog(null)
            setToast(`${dialog.event.name} deleted`)
          }}
        />
      )}
      <Toast message={toast} onDone={clearToast} />
    </main>
  )
}
