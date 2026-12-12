"""Business rules for events."""

from sqlalchemy.orm import Session

from app.events.models import Event
from app.events.schemas import EventCreate


def create_event(db: Session, data: EventCreate) -> Event:
    event = Event(**data.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event
