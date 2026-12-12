"""Business rules for bookings."""

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.auth.models import User
from app.bookings.models import Booking
from app.core.errors import ConflictError
from app.core.time import utc_now
from app.events.models import Event
from app.events.service import get_event


def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
    event = get_event(db, event_id)
    if event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    # Take the seats with ONE conditional UPDATE. The database checks "enough
    # seats?" and subtracts in a single step, so two requests cannot both take
    # the last seat. If no row changed, there were not enough seats.
    taken = db.execute(
        update(Event)
        .where(Event.id == event.id, Event.seats_available >= tickets)
        .values(seats_available=Event.seats_available - tickets)
    )
    if taken.rowcount == 0:
        db.rollback()
        db.refresh(event)
        raise ConflictError(f"Not enough seats: only {event.seats_available} left")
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
