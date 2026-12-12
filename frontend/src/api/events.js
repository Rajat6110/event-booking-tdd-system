import { apiRequest } from './client'

export const listEvents = () => apiRequest('/events')
export const searchEvents = (filters) => apiRequest('/events/search', { params: filters })
export const getEvent = (id) => apiRequest(`/events/${id}`)
export const createEvent = (data) => apiRequest('/events', { method: 'POST', body: data })
export const updateEvent = (id, data) => apiRequest(`/events/${id}`, { method: 'PUT', body: data })
export const deleteEvent = (id) => apiRequest(`/events/${id}`, { method: 'DELETE' })
export const addSeats = (id, seats) =>
  apiRequest(`/events/${id}/add-seats`, { method: 'POST', body: { seats } })
export const bookEvent = (id, tickets) =>
  apiRequest(`/events/${id}/book`, { method: 'POST', body: { tickets } })
