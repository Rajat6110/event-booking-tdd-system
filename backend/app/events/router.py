"""HTTP endpoints for events. Thin: they only call the service."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_admin
from app.events import service
from app.events.schemas import AddSeatsRequest, EventCreate, EventOut, EventSearch

router = APIRouter(prefix="/api/events", tags=["events"])

# Gatekeepers, run before the route. They only check access, so the route
# itself does not need the user they return.
LOGGED_IN = [Depends(get_current_user)]
ADMIN_ONLY = [Depends(require_admin)]


@router.post(
    "", response_model=EventOut, status_code=status.HTTP_201_CREATED, dependencies=ADMIN_ONLY
)
def create_event(data: EventCreate, db: Session = Depends(get_db)):
    return service.create_event(db, data)


@router.get("", response_model=list[EventOut], dependencies=LOGGED_IN)
def list_events(db: Session = Depends(get_db)):
    return service.list_upcoming_events(db)


# Must be declared before "/{event_id}". FastAPI tries routes in order, and
# would otherwise read "search" as an event id and answer 422.
@router.get("/search", response_model=list[EventOut], dependencies=LOGGED_IN)
def search_events(filters: Annotated[EventSearch, Query()], db: Session = Depends(get_db)):
    return service.search_events(db, filters)


@router.get("/{event_id}", response_model=EventOut, dependencies=LOGGED_IN)
def get_event(event_id: int, db: Session = Depends(get_db)):
    return service.get_event(db, event_id)


@router.put("/{event_id}", response_model=EventOut, dependencies=ADMIN_ONLY)
def update_event(event_id: int, data: EventCreate, db: Session = Depends(get_db)):
    return service.update_event(db, event_id, data)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=ADMIN_ONLY)
def delete_event(event_id: int, db: Session = Depends(get_db)):
    service.delete_event(db, event_id)


@router.post("/{event_id}/add-seats", response_model=EventOut, dependencies=ADMIN_ONLY)
def add_seats(event_id: int, data: AddSeatsRequest, db: Session = Depends(get_db)):
    return service.add_seats(db, event_id, data.seats)
