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

// jsdom has no IntersectionObserver; treat everything as already in view so
// scroll reveals show their content in tests.
globalThis.IntersectionObserver = class {
  constructor(callback) {
    this.callback = callback
  }
  observe(target) {
    this.callback([{ isIntersecting: true, intersectionRatio: 1, target }], this)
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
})
