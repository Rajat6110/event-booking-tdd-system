"""Business rules for events."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.core.time import utc_now
from app.events.models import Event
from app.events.schemas import EventCreate

CODE_TAKEN = "Event code already exists"


def create_event(db: Session, data: EventCreate) -> Event:
    if db.scalar(select(Event).where(Event.event_code == data.event_code)) is not None:
        raise ConflictError(CODE_TAKEN)

    event = Event(**data.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def list_upcoming_events(db: Session) -> list[Event]:
    """Events that have not started yet, soonest first."""
    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
    return list(db.scalars(query))


def get_event(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise NotFoundError("Event not found")
    return event


def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
    event = get_event(db, event_id)
    clash = select(Event).where(Event.event_code == data.event_code, Event.id != event_id)
    if db.scalar(clash) is not None:
        raise ConflictError(CODE_TAKEN)
    for field, value in data.model_dump().items():
        setattr(event, field, value)
    db.commit()
    db.refresh(event)
    return event
