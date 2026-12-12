// Loaded after first paint so Motion's animation engine is not in the
// initial bundle. domMax adds layout animations (cards reflowing on filter).
export { domMax as default } from 'motion/react'
