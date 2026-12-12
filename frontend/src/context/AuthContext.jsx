import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as authApi from '../api/auth'
import { setToken, setUnauthorizedHandler } from '../api/client'

const TOKEN_KEY = 'stub.token'

export const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

// Holds the logged-in user. On page load it restores the session from the
// saved token by asking the backend who the token belongs to.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (localStorage.getItem(TOKEN_KEY) ? 'loading' : 'ready'))
  const [notice, setNotice] = useState(null)

  const saveToken = (value) => {
    setToken(value)
    if (value) localStorage.setItem(TOKEN_KEY, value)
    else localStorage.removeItem(TOKEN_KEY)
  }

  const logout = useCallback((reason) => {
    saveToken(null)
    setUser(null)
    setNotice(reason === 'expired' ? 'Your session expired. Log in again to continue.' : null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => logout('expired'))
    const saved = localStorage.getItem(TOKEN_KEY)
    if (!saved) return undefined
    let active = true
    setToken(saved)
    authApi
      .fetchMe()
      .then((me) => active && setUser(me))
      .catch(() => active && saveToken(null))
      .finally(() => active && setStatus('ready'))
    return () => {
      active = false
      setUnauthorizedHandler(null)
    }
  }, [logout])

  const login = useCallback(async (email, password) => {
    const result = await authApi.login(email, password)
    saveToken(result.access_token)
    setNotice(null)
    setUser(result.user)
    return result.user
  }, [])

  const register = useCallback(
    async (name, email, password) => {
      await authApi.register(name, email, password)
      return login(email, password)
    },
    [login],
  )

  const value = useMemo(
    () => ({ user, status, notice, login, register, logout }),
    [user, status, notice, login, register, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
