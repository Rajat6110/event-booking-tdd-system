"""HTTP endpoints for events. Thin: they only call the service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.models import User
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_admin
from app.events import service
from app.events.schemas import AddSeatsRequest, EventCreate, EventOut

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    data: EventCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return service.create_event(db, data)


@router.get("", response_model=list[EventOut])
def list_events(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    return service.list_upcoming_events(db)


@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    return service.get_event(db, event_id)


@router.put("/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    data: EventCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return service.update_event(db, event_id, data)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    service.delete_event(db, event_id)


@router.post("/{event_id}/add-seats", response_model=EventOut)
def add_seats(
    event_id: int,
    data: AddSeatsRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return service.add_seats(db, event_id, data.seats)
