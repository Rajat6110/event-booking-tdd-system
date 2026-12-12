import { apiRequest } from './client'

export const myBookings = () => apiRequest('/bookings/me')
export const cancelBooking = (id) => apiRequest(`/bookings/${id}/cancel`, { method: 'POST' })
