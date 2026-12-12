import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { afterEach, vi } from 'vitest'

// Tests check behaviour, not animation: finish every Motion animation at once.
MotionGlobalConfig.skipAnimations = true

// A controllable matchMedia. Default: the user has no motion preference.
window.matchMedia = vi.fn((query) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
})
