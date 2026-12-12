import { AnimatePresence, m } from 'motion/react'
import EventCard from './EventCard'
import { EASE_OUT } from '../lib/motion'

// Cards rise in as they scroll into view, staggered across each row. When the
// filters change, remaining cards glide to their new places, removed ones
// fade out and new ones fade in.
export default function EventGrid({ events, now, dimmed = false }) {
  return (
    <div className={`grid gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${dimmed ? 'opacity-60' : ''}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        {events.map((event, i) => (
          <m.div
            key={event.id}
            layout
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '0px 0px -8% 0px' }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
            transition={{ duration: 0.5, delay: (i % 3) * 0.06, ease: EASE_OUT, layout: { duration: 0.42, ease: EASE_OUT } }}
            className="flex"
          >
            <EventCard event={event} now={now} />
          </m.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
