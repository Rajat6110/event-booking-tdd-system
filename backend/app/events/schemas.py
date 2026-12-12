"""Request and response shapes for events."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class EventCreate(BaseModel):
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: datetime
    ticket_price: Decimal
    seats_available: int


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: datetime
    ticket_price: Decimal
    seats_available: int
