"""Business rules for events."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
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
