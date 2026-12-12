import { useEffect, useId, useRef } from 'react'

// A small dialog: focus moves into it, Escape or the backdrop closes it, and
// focus returns to whatever opened it.
export default function Modal({ title, children, onClose }) {
  const titleId = useId()
  const panel = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    panel.current?.querySelector('input, button:not([data-close])')?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 p-0 sm:place-items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="toast w-full max-w-md rounded-t-[12px] bg-card p-6 shadow-2xl sm:rounded-[6px]"
      >
        <h2 id={titleId} className="font-display text-2xl font-extrabold">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  )
}
