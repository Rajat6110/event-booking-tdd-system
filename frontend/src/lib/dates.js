// The backend needs date-times with a time zone offset. A date picker gives a
// plain "2027-01-10", so we turn it into the start or end of that day in the
// user's own time zone, for example "2027-01-10T00:00:00+05:30".

const pad = (n) => String(n).padStart(2, '0')

export function withOffset(date) {
  const minutes = -date.getTimezoneOffset()
  const sign = minutes >= 0 ? '+' : '-'
  const abs = Math.abs(minutes)
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

function localDay(day, h, m, s) {
  const [y, mo, d] = day.split('-').map(Number)
  return withOffset(new Date(y, mo - 1, d, h, m, s))
}

export const startOfLocalDay = (day) => localDay(day, 0, 0, 0)
export const endOfLocalDay = (day) => localDay(day, 23, 59, 59)

// "2027-01-24T19:30" from an <input type="datetime-local"> becomes a full
// date-time with the user's offset.
export function fromLocalInput(value) {
  return withOffset(new Date(value))
}

// The reverse, to fill an <input type="datetime-local"> when editing.
export function toLocalInput(iso) {
  return withOffset(new Date(iso)).slice(0, 16)
}

const fmt = (options) => new Intl.DateTimeFormat('en-IN', options)
const dayMonth = fmt({ day: 'numeric', month: 'short' })
const longDate = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const time = fmt({ hour: 'numeric', minute: '2-digit' })

export function dateParts(iso) {
  const d = new Date(iso)
  return {
    day: String(d.getDate()),
    month: fmt({ month: 'short' }).format(d),
    weekday: fmt({ weekday: 'short' }).format(d),
    time: time.format(d),
  }
}

export const formatDayMonth = (iso) => dayMonth.format(new Date(iso))
export const formatLongDate = (iso) => longDate.format(new Date(iso))
export const formatTime = (iso) => time.format(new Date(iso))
