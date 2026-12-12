import { useCallback, useEffect, useRef, useState } from 'react'

// Runs an async loader and tracks loading, data and error. `reload` runs it
// again; `setData` lets a page update the list after a change (book, cancel).
// Results from an older run are ignored if a newer one has started.
export function useAsync(loader, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const run = useRef(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(loader, deps)

  const reload = useCallback(() => {
    const id = ++run.current
    setState((s) => ({ ...s, status: 'loading', error: null }))
    load().then(
      (data) => id === run.current && setState({ status: 'success', data, error: null }),
      (error) => id === run.current && setState({ status: 'error', data: null, error }),
    )
  }, [load])

  useEffect(() => {
    reload()
  }, [reload])

  const setData = useCallback((update) => {
    setState((s) => ({ ...s, data: typeof update === 'function' ? update(s.data) : update }))
  }, [])

  return { ...state, reload, setData }
}
