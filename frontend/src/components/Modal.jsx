import { m } from 'motion/react'
import { useEffect, useId, useRef } from 'react'
import { EASE_OUT } from '../lib/motion'

// A small dialog: focus moves into it, Escape or the backdrop closes it, and
// focus returns to whatever opened it. Render it inside <AnimatePresence> so
// it can animate out as well as in.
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
    <m.div
      className="fixed inset-0 z-50 grid place-items-end bg-ink/50 p-0 sm:place-items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: 0.22 }}
    >
      <m.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-t-[12px] bg-card p-6 shadow-2xl sm:rounded-[6px]"
        initial={{ opacity: 0, y: 32, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98, transition: { duration: 0.18 } }}
        transition={{ duration: 0.36, ease: EASE_OUT }}
      >
        <h2 id={titleId} className="font-display text-2xl font-extrabold">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
      </m.div>
    </m.div>
  )
}
