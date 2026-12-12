"""Request and response shapes for events."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictInt,
    StringConstraints,
    field_validator,
)

from app.core.time import utc_now

# "rock24 " and "ROCK24" are the same event code.
EventCode = Annotated[
    str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=20)
]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Category = Literal["concert", "conference", "sports", "theatre"]
# Money: never negative, at most 2 decimal places (the column keeps exactly 2).
Price = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
SeatCount = Annotated[int, Field(ge=0)]


class EventCreate(BaseModel):
    event_code: EventCode
    name: Text
    venue: Text
    category: Category
    starts_at: AwareDatetime  # must include a time zone offset, e.g. +05:30 or Z
    ticket_price: Price
    seats_available: SeatCount

    @field_validator("starts_at")
    @classmethod
    def must_be_in_the_future(cls, value: datetime) -> datetime:
        if value <= utc_now():
            raise ValueError("Event must start in the future")
        return value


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


class AddSeatsRequest(BaseModel):
    # Strict: "50", 2.5 and true are rejected instead of being quietly converted.
    seats: Annotated[StrictInt, Field(gt=0)]
