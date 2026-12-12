import { useEffect, useState } from 'react'

// The current time, refreshed every 30 seconds, so an event that starts while
// the page is open flips to "Event has started" without a reload.
export function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), interval)
    return () => clearInterval(timer)
  }, [interval])
  return now
}
