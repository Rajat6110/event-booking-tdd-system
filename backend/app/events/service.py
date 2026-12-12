"""Business rules for events."""

from sqlalchemy import exists, select, update
from sqlalchemy.orm import Session

from app.bookings.models import Booking, BookingStatus
from app.core.errors import ConflictError, NotFoundError
from app.core.time import utc_now
from app.events.models import Event
from app.events.schemas import EventCreate, EventSearch

CODE_TAKEN = "Event code already exists"


def _ensure_code_is_free(db: Session, event_code: str, ignore_event_id: int | None = None) -> None:
    """Raise ConflictError if another event already uses this code."""
    query = select(Event).where(Event.event_code == event_code)
    if ignore_event_id is not None:
        query = query.where(Event.id != ignore_event_id)
    if db.scalar(query) is not None:
        raise ConflictError(CODE_TAKEN)


def create_event(db: Session, data: EventCreate) -> Event:
    _ensure_code_is_free(db, data.event_code)

    event = Event(**data.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def list_upcoming_events(db: Session) -> list[Event]:
    """Events that have not started yet, soonest first."""
    return search_events(db, EventSearch())


def get_event(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise NotFoundError("Event not found")
    return event


def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
    event = get_event(db, event_id)
    _ensure_code_is_free(db, data.event_code, ignore_event_id=event_id)
    for field, value in data.model_dump().items():
        setattr(event, field, value)
    db.commit()
    db.refresh(event)
    return event


def delete_event(db: Session, event_id: int) -> None:
    event = get_event(db, event_id)
    has_confirmed = exists().where(
        Booking.event_id == event_id, Booking.status == BookingStatus.CONFIRMED
    )
    if db.scalar(select(has_confirmed)):
        raise ConflictError("Event has confirmed bookings and cannot be deleted")
    # Only cancelled bookings (if any) are left. The check above and this delete
    # run in one transaction; the database cascade removes the cancelled bookings.
    db.delete(event)
    db.commit()


def add_seats(db: Session, event_id: int, seats: int) -> Event:
    event = get_event(db, event_id)
    # One UPDATE that adds in the database, so two admins adding seats at the
    # same moment cannot overwrite each other's change.
    db.execute(
        update(Event)
        .where(Event.id == event_id)
        .values(seats_available=Event.seats_available + seats)
    )
    db.commit()
    db.refresh(event)
    return event


def _contains(column, text: str):
    """Case-insensitive "contains", treating % and _ in the text literally."""
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return column.ilike(f"%{escaped}%", escape="\\")


def search_events(db: Session, filters: EventSearch) -> list[Event]:
    """Upcoming events, soonest first, narrowed by each filter that was given."""
    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
    if filters.name:
        query = query.where(_contains(Event.name, filters.name))
    if filters.venue:
        query = query.where(_contains(Event.venue, filters.venue))
    if filters.category:
        query = query.where(_contains(Event.category, filters.category))
    if filters.date_from:
        query = query.where(Event.starts_at >= filters.date_from)
    if filters.date_to:
        query = query.where(Event.starts_at <= filters.date_to)
    if filters.min_price is not None:
        query = query.where(Event.ticket_price >= filters.min_price)
    if filters.max_price is not None:
        query = query.where(Event.ticket_price <= filters.max_price)
    return list(db.scalars(query))
