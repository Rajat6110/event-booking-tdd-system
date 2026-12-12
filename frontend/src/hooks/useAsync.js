import { useCallback, useEffect, useRef, useState } from 'react'

// Runs an async loader and tracks loading, data and error. It runs again when
// `key` changes; `reload` runs it on demand; `setData` lets a page update the
// result after a change (book, cancel). An older run's result is ignored once
// a newer one has started.
export function useAsync(loader, key = '') {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const latestLoader = useRef(loader)
  const run = useRef(0)

  useEffect(() => {
    latestLoader.current = loader
  })

  const reload = useCallback(() => {
    const id = ++run.current
    setState((s) => ({ ...s, status: 'loading', error: null }))
    latestLoader.current().then(
      (data) => id === run.current && setState({ status: 'success', data, error: null }),
      (error) => id === run.current && setState({ status: 'error', data: null, error }),
    )
  }, [])

  useEffect(() => {
    reload()
  }, [key, reload])

  const setData = useCallback((update) => {
    setState((s) => ({ ...s, data: typeof update === 'function' ? update(s.data) : update }))
  }, [])

  return { ...state, reload, setData }
}
