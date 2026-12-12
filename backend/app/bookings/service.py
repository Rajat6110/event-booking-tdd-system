"""Business rules for bookings."""

from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from app.auth.models import User
from app.bookings.models import Booking, BookingStatus
from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.core.time import utc_now
from app.events.models import Event
from app.events.service import get_event


def _take_seats(db: Session, event: Event, tickets: int) -> None:
    """Subtract seats with ONE conditional UPDATE, or raise ConflictError.

    The database checks "enough seats?" and subtracts in a single step, so two
    requests cannot both take the last seat. If no row changed, there were not
    enough seats, and nothing was changed.
    """
    taken = db.execute(
        update(Event)
        .where(Event.id == event.id, Event.seats_available >= tickets)
        .values(seats_available=Event.seats_available - tickets)
    )
    if taken.rowcount == 0:
        db.rollback()
        db.refresh(event)
        raise ConflictError(f"Not enough seats: only {event.seats_available} left")


def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
    """Book tickets for a user. The seat change and the booking are saved together."""
    event = get_event(db, event_id)
    if event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    _take_seats(db, event, tickets)
    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=tickets,
        unit_price=event.ticket_price,
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def list_my_bookings(db: Session, user: User) -> list[Booking]:
    """The user's own bookings, newest first, with each booking's event loaded."""
    query = (
        select(Booking)
        .where(Booking.user_id == user.id)
        .options(selectinload(Booking.event))
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
    )
    return list(db.scalars(query))


def cancel_booking(db: Session, user: User, booking_id: int) -> Booking:
    booking = db.get(Booking, booking_id)
    if booking is None:
        raise NotFoundError("Booking not found")
    if booking.user_id != user.id:
        raise ForbiddenError("You can only cancel your own bookings")
    if booking.status == BookingStatus.CANCELLED:
        raise ConflictError("Booking is already cancelled")
    if booking.event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    # Flip the status with ONE conditional UPDATE, so only one of two
    # simultaneous cancels can succeed. Seats are given back only if it did.
    flipped = db.execute(
        update(Booking)
        .where(Booking.id == booking.id, Booking.status == BookingStatus.CONFIRMED)
        .values(status=BookingStatus.CANCELLED, cancelled_at=utc_now())
    )
    if flipped.rowcount == 0:
        db.rollback()
        raise ConflictError("Booking is already cancelled")
    db.execute(
        update(Event)
        .where(Event.id == booking.event_id)
        .values(seats_available=Event.seats_available + booking.tickets)
    )
    db.commit()
    db.refresh(booking)
    return booking
