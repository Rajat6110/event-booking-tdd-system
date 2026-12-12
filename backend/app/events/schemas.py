"""Request and response shapes for events."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict

# "rock24 " and "ROCK24" are the same event code.
EventCode = Annotated[str, AfterValidator(lambda code: code.strip().upper())]


class EventCreate(BaseModel):
    event_code: EventCode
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
