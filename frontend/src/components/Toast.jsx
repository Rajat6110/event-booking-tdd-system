import { useEffect } from 'react'

// A short confirmation at the bottom of the screen that clears itself.
export default function Toast({ message, onDone, duration = 4000 }) {
  useEffect(() => {
    if (!message) return undefined
    const timer = setTimeout(onDone, duration)
    return () => clearTimeout(timer)
  }, [message, onDone, duration])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" role="status" aria-live="polite">
      {message && (
        <p key={message} className="toast pointer-events-auto rounded-[6px] bg-ink px-5 py-3 text-sm font-medium text-paper shadow-lg">
          {message}
        </p>
      )}
    </div>
  )
}
