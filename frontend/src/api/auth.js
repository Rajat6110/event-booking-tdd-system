import { apiRequest } from './client'

export const login = (email, password) =>
  apiRequest('/auth/login', { method: 'POST', body: { email, password } })

export const register = (name, email, password) =>
  apiRequest('/auth/register', { method: 'POST', body: { name, email, password } })

export const fetchMe = () => apiRequest('/auth/me')
