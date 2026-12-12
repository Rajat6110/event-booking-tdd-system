"""HTTP endpoints for bookings. Thin: they only call the service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.models import User
from app.bookings import service
from app.bookings.schemas import BookingOut, BookingRequest
from app.core.database import get_db
from app.core.dependencies import get_current_user

router = APIRouter(prefix="/api", tags=["bookings"])


@router.post("/events/{event_id}/book", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def book_tickets(
    event_id: int,
    data: BookingRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.book_tickets(db, user, event_id, data.tickets)


@router.get("/bookings/me", response_model=list[BookingOut])
def my_bookings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return service.list_my_bookings(db, user)


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.cancel_booking(db, user, booking_id)
