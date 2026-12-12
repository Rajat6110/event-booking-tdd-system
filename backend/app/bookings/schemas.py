"""Request and response shapes for bookings."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from app.events.schemas import EventOut


class BookingRequest(BaseModel):
    # Strict: "2", 2.5 and true are rejected instead of being quietly converted.
    tickets: Annotated[StrictInt, Field(ge=1)]


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    event_id: int
    tickets: int
    unit_price: Decimal
    total_price: Decimal
    status: str
    booked_at: datetime
    cancelled_at: datetime | None
    event: EventOut
