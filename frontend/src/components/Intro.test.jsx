import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Intro, { INTRO_KEY } from './Intro'

function renderApp() {
  return render(
    <Intro>
      <p>Discover page</p>
    </Intro>,
  )
}

function preferReducedMotion(value) {
  window.matchMedia.mockImplementation((query) => ({
    matches: value && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
}

describe('Intro', () => {
  afterEach(() => {
    preferReducedMotion(false)
    vi.useRealTimers()
  })

  it('plays on the first visit of a browser session, over an app that is already rendered', () => {
    renderApp()

    expect(screen.getByTestId('intro')).toBeInTheDocument()
    expect(screen.getByText('Discover page')).toBeInTheDocument()
    expect(sessionStorage.getItem(INTRO_KEY)).toBe('1')
  })

  it('does not play again in the same session', () => {
    sessionStorage.setItem(INTRO_KEY, '1')

    renderApp()

    expect(screen.queryByTestId('intro')).not.toBeInTheDocument()
    expect(screen.getByText('Discover page')).toBeInTheDocument()
  })

  it('removes itself after about two seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    renderApp()

    await act(() => vi.advanceTimersByTimeAsync(2100))
    vi.useRealTimers()

    await waitFor(() => expect(screen.queryByTestId('intro')).not.toBeInTheDocument())
  })

  it('can be skipped with a click so it never blocks the app', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByTestId('intro'))

    await waitFor(() => expect(screen.queryByTestId('intro')).not.toBeInTheDocument())
  })

  it('is skipped entirely when the user prefers reduced motion', () => {
    preferReducedMotion(true)

    renderApp()

    expect(screen.queryByTestId('intro')).not.toBeInTheDocument()
    expect(sessionStorage.getItem(INTRO_KEY)).toBe('1')
  })
})
