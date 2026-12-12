import { useEffect, useState } from 'react'

// The value, but only after it has stopped changing for `delay` ms, so typing
// in the search box sends one request instead of one per keystroke.
export function useDebounced(value, delay = 300) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}
