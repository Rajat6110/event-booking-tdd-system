import { AnimatePresence, m } from 'motion/react'
import { useEffect, useState } from 'react'
import { EASE_IN_OUT, EASE_OUT as EASE } from '../lib/motion'

export const INTRO_KEY = 'stub.introSeen'
const DURATION = 1400 // ms the intro stays before lifting away

const hasSeen = () => {
  try {
    return sessionStorage.getItem(INTRO_KEY) === '1'
  } catch {
    return true
  }
}
const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

// A short branded opening, once per browser session. The app renders
// underneath from the first frame, so the intro never delays it: when the
// curtain lifts, the page is already there. A click or key skips it.
export default function Intro({ children }) {
  const [playing, setPlaying] = useState(() => !hasSeen() && !prefersReducedMotion())

  const [startedPlaying] = useState(playing)

  useEffect(() => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1')
    } catch {
      // Private mode without storage: the intro simply plays again next time.
    }
  }, [])

  // Page-load animations (hero, auth photo) wait for the curtain via a CSS
  // variable. The class stays until they have finished, even if the intro is
  // skipped, so a running animation is never cut short.
  useEffect(() => {
    if (!startedPlaying) return undefined
    const root = document.documentElement
    root.classList.add('intro-playing')
    const timer = setTimeout(() => root.classList.remove('intro-playing'), DURATION + 2000)
    return () => {
      clearTimeout(timer)
      root.classList.remove('intro-playing')
    }
  }, [startedPlaying])

  useEffect(() => {
    if (!playing) return undefined
    const stop = () => setPlaying(false)
    const timer = setTimeout(stop, DURATION)
    window.addEventListener('keydown', stop)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', stop)
    }
  }, [playing])

  return (
    <>
      {children}
      <AnimatePresence>
        {playing && (
          <m.div
            data-testid="intro"
            aria-hidden="true"
            className="intro"
            onClick={() => setPlaying(false)}
            initial={{ clipPath: 'inset(0 0 0% 0)' }}
            exit={{ clipPath: 'inset(0 0 100% 0)', transition: { duration: 0.5, ease: EASE_IN_OUT } }}
          >
            <span className="intro-beam intro-beam-a" />
            <span className="intro-beam intro-beam-b" />
            <m.div
              className="intro-lockup"
              exit={{ opacity: 0, y: -24, transition: { duration: 0.35, ease: EASE } }}
            >
              <m.span
                className="intro-ticket"
                initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={{ duration: 0.7, ease: EASE }}
              />
              <span className="intro-word">
                {'Stub'.split('').map((letter, i) => (
                  <span key={i} className="intro-clip">
                    <m.span
                      className="inline-block"
                      initial={{ y: '110%' }}
                      animate={{ y: '0%' }}
                      transition={{ duration: 0.7, delay: 0.25 + i * 0.06, ease: EASE }}
                    >
                      {letter}
                    </m.span>
                  </span>
                ))}
              </span>
              <m.span
                className="intro-tagline"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.7, ease: EASE }}
              >
                Live events across India
              </m.span>
              <m.span
                className="intro-rule"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 1.1, delay: 0.4, ease: EASE }}
              />
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
}
