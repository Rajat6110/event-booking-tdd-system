import { m } from 'motion/react'
import { EASE_OUT } from '../lib/motion'

// Fades and lifts its content in the first time it scrolls into view.
export default function Reveal({ as = 'div', delay = 0, children, ...props }) {
  const Tag = m[as]
  return (
    <Tag
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.6, delay, ease: EASE_OUT }}
      {...props}
    >
      {children}
    </Tag>
  )
}
