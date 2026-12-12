# Phase 4 log: booking

Every TDD step is shown in the order it happened, with real test output. As you asked, the phase is committed as three commits at the end: `test:`, `feat:` and `refactor:`.

## Step 1: Booking model

### Red
The `bookings` table from the data model. The database itself rejects 0 tickets, an unknown status, and a booking that points at a missing event or user (this last check works only because Phase 0 turned SQLite's foreign keys on).

`backend/tests/unit/test_booking_model.py`
```python
"""The bookings table: links a user to an event, at least 1 ticket, a known status."""

from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy.exc import IntegrityError

from app.auth.models import User
from app.bookings.models import Booking


@pytest.fixture
def user(db_session):
    user = User(name="Asha", email="asha@example.com", hashed_password="x")
    db_session.add(user)
    db_session.commit()
    return user


def _booking(user, event, **overrides):
    data = {
        "user_id": user.id,
        "event_id": event.id,
        "tickets": 2,
        "unit_price": Decimal("199.99"),
        "total_price": Decimal("399.98"),
    }
    data.update(overrides)
    return Booking(**data)


def test_new_booking_is_confirmed_with_a_booked_at_time(db_session, user, make_event):
    booking = _booking(user, make_event())
    db_session.add(booking)
    db_session.commit()
    db_session.refresh(booking)

    assert booking.id is not None
    assert booking.status == "confirmed"
    assert booking.booked_at.utcoffset() == timedelta(0)
    assert booking.cancelled_at is None
    assert booking.total_price == Decimal("399.98")


@pytest.mark.parametrize(
    "overrides",
    [{"tickets": 0}, {"status": "pending"}, {"event_id": 999}, {"user_id": 999}],
    ids=["zero-tickets", "unknown-status", "missing-event", "missing-user"],
)
def test_database_rejects_invalid_bookings(db_session, user, make_event, overrides):
    db_session.add(_booking(user, make_event(), **overrides))

    with pytest.raises(IntegrityError):
        db_session.commit()
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 115 items / 1 error

==================================== ERRORS ====================================
______________ ERROR collecting tests/unit/test_booking_model.py _______________
ImportError while importing test module 'backend/tests/unit/test_booking_model.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_booking_model.py:10: in <module>
    from app.bookings.models import Booking
E   ModuleNotFoundError: No module named 'app.bookings.models'
=========================== short test summary info ============================
ERROR tests/unit/test_booking_model.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.16s ===============================
```

### Green

`backend/app/bookings/models.py`
```python
"""The Booking table."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.time import UTCDateTime, utc_now


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint("tickets >= 1", name="at_least_one_ticket"),
        CheckConstraint("status IN ('confirmed', 'cancelled')", name="known_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), index=True)
    tickets: Mapped[int]
    # The price per ticket at the moment of booking. Later price changes do
    # not affect bookings that were already made.
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    status: Mapped[str] = mapped_column(String(20), default="confirmed")
    booked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
    cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime, default=None)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 120 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_current_user.py ......                                    [  8%]
tests/api/test_event_add_seats.py ..........                             [ 16%]
tests/api/test_event_create.py .....................                     [ 34%]
tests/api/test_event_delete.py ....                                      [ 37%]
tests/api/test_event_detail.py ...                                       [ 40%]
tests/api/test_event_list.py ...                                         [ 42%]
tests/api/test_event_search.py ...................                       [ 58%]
tests/api/test_event_update.py .......                                   [ 64%]
tests/api/test_health.py .                                               [ 65%]
tests/api/test_login.py ...                                              [ 67%]
tests/api/test_register.py ...........                                   [ 76%]
tests/unit/test_booking_model.py .....                                   [ 80%]
tests/unit/test_config.py ...                                            [ 83%]
tests/unit/test_create_admin.py ..                                       [ 85%]
tests/unit/test_create_admin_script.py ..                                [ 86%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 120 passed in 14.48s =============================
```

## Step 2: book tickets

### Red

`backend/tests/api/test_booking_create.py`
```python
"""POST /api/events/{id}/book with {"tickets": 2} books tickets for the logged-in user."""

from decimal import Decimal


def _book(client, headers, event_id, tickets):
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)


def _seats_left(db_session, event):
    db_session.refresh(event)
    return event.seats_available


def test_booking_two_tickets_confirms_and_takes_two_seats(
    client, register_and_login, make_event, db_session
):
    login = register_and_login()
    event = make_event(seats_available=10, ticket_price=Decimal("100.00"))

    response = _book(client, login["headers"], event.id, 2)

    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["event_id"] == event.id
    assert body["user_id"] == login["user"]["id"]
    assert body["tickets"] == 2
    assert body["status"] == "confirmed"
    assert body["booked_at"]
    assert _seats_left(db_session, event) == 8
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 121 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py F                                       [  4%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 17%]
tests/api/test_event_create.py .....................                     [ 34%]
tests/api/test_event_delete.py ....                                      [ 38%]
tests/api/test_event_detail.py ...                                       [ 40%]
tests/api/test_event_list.py ...                                         [ 42%]
tests/api/test_event_search.py ...................                       [ 58%]
tests/api/test_event_update.py .......                                   [ 64%]
tests/api/test_health.py .                                               [ 65%]
tests/api/test_login.py ...                                              [ 67%]
tests/api/test_register.py ...........                                   [ 76%]
tests/unit/test_booking_model.py .....                                   [ 80%]
tests/unit/test_config.py ...                                            [ 83%]
tests/unit/test_create_admin.py ..                                       [ 85%]
tests/unit/test_create_admin_script.py ..                                [ 86%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________ test_booking_two_tickets_confirms_and_takes_two_seats _____________
tests/api/test_booking_create.py:23: in test_booking_two_tickets_confirms_and_takes_two_seats
    assert response.status_code == 201
E   assert 404 == 201
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_booking_create.py::test_booking_two_tickets_confirms_and_takes_two_seats
======================== 1 failed, 120 passed in 15.35s ========================
```

### Green
The simplest version that passes: load the event, subtract the seats in Python, save the booking. No checks yet; each one arrives with its own red test below.

`backend/app/bookings/schemas.py`
```python
"""Request and response shapes for bookings."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class BookingRequest(BaseModel):
    tickets: int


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
```

`backend/app/bookings/service.py`
```python
"""Business rules for bookings."""

from sqlalchemy.orm import Session

from app.auth.models import User
from app.bookings.models import Booking
from app.events.service import get_event


def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
    event = get_event(db, event_id)
    event.seats_available -= tickets
    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=tickets,
        unit_price=event.ticket_price,
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking
```

`backend/app/bookings/router.py`
```python
"""HTTP endpoints for bookings. Thin: they only call the service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.models import User
from app.bookings import service
from app.bookings.schemas import BookingOut, BookingRequest
from app.core.database import get_db
from app.core.dependencies import get_current_user

router = APIRouter(prefix="/api", tags=["bookings"])


@router.post("/events/{event_id}/book", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def book_tickets(
    event_id: int,
    data: BookingRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.book_tickets(db, user, event_id, data.tickets)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 121 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py .                                       [  4%]
tests/api/test_current_user.py ......                                    [  9%]
tests/api/test_event_add_seats.py ..........                             [ 17%]
tests/api/test_event_create.py .....................                     [ 34%]
tests/api/test_event_delete.py ....                                      [ 38%]
tests/api/test_event_detail.py ...                                       [ 40%]
tests/api/test_event_list.py ...                                         [ 42%]
tests/api/test_event_search.py ...................                       [ 58%]
tests/api/test_event_update.py .......                                   [ 64%]
tests/api/test_health.py .                                               [ 65%]
tests/api/test_login.py ...                                              [ 67%]
tests/api/test_register.py ...........                                   [ 76%]
tests/unit/test_booking_model.py .....                                   [ 80%]
tests/unit/test_config.py ...                                            [ 83%]
tests/unit/test_create_admin.py ..                                       [ 85%]
tests/unit/test_create_admin_script.py ..                                [ 86%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 121 passed in 15.02s =============================
```

## Step 3: exact total and price snapshot

### Red (guard tests)

```python
def test_total_price_is_exact(client, register_and_login, make_event):
    event = make_event(ticket_price=Decimal("199.99"))

    body = _book(client, register_and_login()["headers"], event.id, 3).json()

    assert body["unit_price"] == "199.99"
    assert body["total_price"] == "599.97"


def test_booking_keeps_its_price_after_the_event_price_changes(
    client, register_and_login, admin_headers, make_event, db_session
):
    headers = register_and_login()["headers"]
    event = make_event(ticket_price=Decimal("100.00"))
    booking_id = _book(client, headers, event.id, 2).json()["id"]

    payload = client.get(f"/api/events/{event.id}", headers=headers).json()
    del payload["id"]
    payload["ticket_price"] = "500.00"
    assert client.put(f"/api/events/{event.id}", json=payload, headers=admin_headers).status_code == 200

    booking = db_session.get(Booking, booking_id)
    assert booking.unit_price == Decimal("100.00")
    assert booking.total_price == Decimal("200.00")
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 123 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py ...                                     [  5%]
tests/api/test_current_user.py ......                                    [ 10%]
tests/api/test_event_add_seats.py ..........                             [ 18%]
tests/api/test_event_create.py .....................                     [ 35%]
tests/api/test_event_delete.py ....                                      [ 39%]
tests/api/test_event_detail.py ...                                       [ 41%]
tests/api/test_event_list.py ...                                         [ 43%]
tests/api/test_event_search.py ...................                       [ 59%]
tests/api/test_event_update.py .......                                   [ 65%]
tests/api/test_health.py .                                               [ 65%]
tests/api/test_login.py ...                                              [ 68%]
tests/api/test_register.py ...........                                   [ 77%]
tests/unit/test_booking_model.py .....                                   [ 81%]
tests/unit/test_config.py ...                                            [ 83%]
tests/unit/test_create_admin.py ..                                       [ 85%]
tests/unit/test_create_admin_script.py ..                                [ 86%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 95%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 123 passed in 16.53s =============================
```

Both passed on their first run. The step 2 code already copies the event's price into the booking (`unit_price`) and multiplies in Python `Decimal`, and the column keeps exactly 2 decimals. I kept them as guards: they will catch anyone who later computes a booking's price from the event's *current* price, or switches to floats. I did not fake a red.

## Step 4: ticket count validation

### Red
The PDF says a rejected booking must not change the seats, so every case also re-reads the event.

```python
@pytest.mark.parametrize(
    "tickets", [0, -1, 2.5, "2", True, None], ids=["zero", "negative", "decimal", "string", "bool", "null"]
)
def test_bad_ticket_count_returns_422_and_seats_stay_the_same(
    client, register_and_login, make_event, db_session, tickets
):
    event = make_event(seats_available=10)

    response = _book(client, register_and_login()["headers"], event.id, tickets)

    assert response.status_code == 422
    assert _seats_left(db_session, event) == 10


def test_missing_tickets_field_returns_422(client, register_and_login, make_event):
    event = make_event()

    response = client.post(f"/api/events/{event.id}/book", json={}, headers=register_and_login()["headers"])

    assert response.status_code == 422
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 130 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py ...FF.FF..                              [ 10%]
tests/api/test_current_user.py ......                                    [ 15%]
tests/api/test_event_add_seats.py ..........                             [ 23%]
tests/api/test_event_create.py .....................                     [ 39%]
tests/api/test_event_delete.py ....                                      [ 42%]
tests/api/test_event_detail.py ...                                       [ 44%]
tests/api/test_event_list.py ...                                         [ 46%]
tests/api/test_event_search.py ...................                       [ 61%]
tests/api/test_event_update.py .......                                   [ 66%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_model.py .....                                   [ 82%]
tests/unit/test_config.py ...                                            [ 84%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 87%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_______ test_bad_ticket_count_returns_422_and_seats_stay_the_same[zero] ________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: CHECK constraint failed: at_least_one_ticket

The above exception was the direct cause of the following exception:
tests/api/test_booking_create.py:72: in test_bad_ticket_count_returns_422_and_seats_stay_the_same
    response = _book(client, register_and_login()["headers"], event.id, tickets)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_booking_create.py:11: in _book
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1204: in post
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/bookings/router.py:22: in book_tickets
    return service.book_tickets(db, user, event_id, data.tickets)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/bookings/service.py:21: in book_tickets
    db.commit()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2177: in commit
    trans.commit(_to_root=True)
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction.commit>:2: in commit
    return target(fn, self, _to_root=_to_root)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1412: in commit
    self._prepare_impl()
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction._prepare_impl>:2: in _prepare_impl
    return target(fn, self)
           ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1386: in _prepare_impl
    self.session.flush()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4626: in flush
    self._flush(objects)
<sqlalchemy generated warned() wrapper for sqlalchemy.orm.session.Session._flush>:2: in _flush
    return target(fn, self, objects=objects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/deprecations.py:281: in warned
    return fn(*args, **kwargs)  # type: ignore[no-any-return]
           ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4769: in _flush
    with util.safe_reraise():
         ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/langhelpers.py:166: in __exit__
    raise exc_value.with_traceback(exc_tb)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4730: in _flush
    flush_context.execute()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:467: in execute
    rec.execute(self)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:643: in execute
    util.preloaded.orm_persistence._save_obj(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:92: in _save_obj
    _emit_insert_statements(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:1250: in _emit_insert_statements
    result = connection.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) CHECK constraint failed: at_least_one_ticket
E   [SQL: INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, status, booked_at, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)]
E   [parameters: (1, 1, 0, 100.0, 0.0, 'confirmed', '2026-12-12 11:34:49.203019', None)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
_____ test_bad_ticket_count_returns_422_and_seats_stay_the_same[negative] ______
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: CHECK constraint failed: at_least_one_ticket

The above exception was the direct cause of the following exception:
tests/api/test_booking_create.py:72: in test_bad_ticket_count_returns_422_and_seats_stay_the_same
    response = _book(client, register_and_login()["headers"], event.id, tickets)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_booking_create.py:11: in _book
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1204: in post
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/bookings/router.py:22: in book_tickets
    return service.book_tickets(db, user, event_id, data.tickets)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/bookings/service.py:21: in book_tickets
    db.commit()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2177: in commit
    trans.commit(_to_root=True)
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction.commit>:2: in commit
    return target(fn, self, _to_root=_to_root)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1412: in commit
    self._prepare_impl()
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction._prepare_impl>:2: in _prepare_impl
    return target(fn, self)
           ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1386: in _prepare_impl
    self.session.flush()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4626: in flush
    self._flush(objects)
<sqlalchemy generated warned() wrapper for sqlalchemy.orm.session.Session._flush>:2: in _flush
    return target(fn, self, objects=objects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/deprecations.py:281: in warned
    return fn(*args, **kwargs)  # type: ignore[no-any-return]
           ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4769: in _flush
    with util.safe_reraise():
         ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/langhelpers.py:166: in __exit__
    raise exc_value.with_traceback(exc_tb)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4730: in _flush
    flush_context.execute()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:467: in execute
    rec.execute(self)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:643: in execute
    util.preloaded.orm_persistence._save_obj(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:92: in _save_obj
    _emit_insert_statements(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:1250: in _emit_insert_statements
    result = connection.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) CHECK constraint failed: at_least_one_ticket
E   [SQL: INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, status, booked_at, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)]
E   [parameters: (1, 1, -1, 100.0, -100.0, 'confirmed', '2026-12-12 11:34:50.045409', None)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
______ test_bad_ticket_count_returns_422_and_seats_stay_the_same[string] _______
tests/api/test_booking_create.py:74: in test_bad_ticket_count_returns_422_and_seats_stay_the_same
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
_______ test_bad_ticket_count_returns_422_and_seats_stay_the_same[bool] ________
tests/api/test_booking_create.py:74: in test_bad_ticket_count_returns_422_and_seats_stay_the_same
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_booking_create.py::test_bad_ticket_count_returns_422_and_seats_stay_the_same[zero]
FAILED tests/api/test_booking_create.py::test_bad_ticket_count_returns_422_and_seats_stay_the_same[negative]
FAILED tests/api/test_booking_create.py::test_bad_ticket_count_returns_422_and_seats_stay_the_same[string]
FAILED tests/api/test_booking_create.py::test_bad_ticket_count_returns_422_and_seats_stay_the_same[bool]
======================== 4 failed, 126 passed in 18.34s ========================
```

Note: `decimal`, `null` and the missing field already gave 422 in the red run (Pydantic will not turn 2.5 or nothing into a whole number). The 4 real failures: `0` and `-1` crashed in the database, and `"2"` and `true` were quietly accepted as 2 and 1 tickets.

### Green

```python
class BookingRequest(BaseModel):
    # Strict: "2", 2.5 and true are rejected instead of being quietly converted.
    tickets: Annotated[StrictInt, Field(ge=1)]

```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 130 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py ..........                              [ 10%]
tests/api/test_current_user.py ......                                    [ 15%]
tests/api/test_event_add_seats.py ..........                             [ 23%]
tests/api/test_event_create.py .....................                     [ 39%]
tests/api/test_event_delete.py ....                                      [ 42%]
tests/api/test_event_detail.py ...                                       [ 44%]
tests/api/test_event_list.py ...                                         [ 46%]
tests/api/test_event_search.py ...................                       [ 61%]
tests/api/test_event_update.py .......                                   [ 66%]
tests/api/test_health.py .                                               [ 67%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_model.py .....                                   [ 82%]
tests/unit/test_config.py ...                                            [ 84%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 87%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 130 passed in 17.23s =============================
```

## Step 5: not enough seats

### Red

```python
def test_more_tickets_than_seats_returns_409_and_seats_stay_the_same(
    client, register_and_login, make_event, db_session
):
    event = make_event(seats_available=3)

    response = _book(client, register_and_login()["headers"], event.id, 4)

    assert response.status_code == 409
    assert response.json() == {"detail": "Not enough seats: only 3 left"}
    assert _seats_left(db_session, event) == 3


def test_booking_exactly_the_last_seats_works_and_leaves_zero(
    client, register_and_login, make_event, db_session
):
    event = make_event(seats_available=3)

    response = _book(client, register_and_login()["headers"], event.id, 3)

    assert response.status_code == 201
    assert _seats_left(db_session, event) == 0


def test_sold_out_event_returns_409(client, register_and_login, make_event):
    event = make_event(seats_available=0)

    response = _book(client, register_and_login()["headers"], event.id, 1)

    assert response.status_code == 409
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 133 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py ..........F.F                           [ 12%]
tests/api/test_current_user.py ......                                    [ 17%]
tests/api/test_event_add_seats.py ..........                             [ 24%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py ....                                      [ 43%]
tests/api/test_event_detail.py ...                                       [ 45%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 68%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_model.py .....                                   [ 82%]
tests/unit/test_config.py ...                                            [ 84%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 87%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_______ test_more_tickets_than_seats_returns_409_and_seats_stay_the_same _______
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: CHECK constraint failed: seats_not_negative

The above exception was the direct cause of the following exception:
tests/api/test_booking_create.py:91: in test_more_tickets_than_seats_returns_409_and_seats_stay_the_same
    response = _book(client, register_and_login()["headers"], event.id, 4)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_booking_create.py:11: in _book
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1204: in post
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/bookings/router.py:22: in book_tickets
    return service.book_tickets(db, user, event_id, data.tickets)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/bookings/service.py:21: in book_tickets
    db.commit()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2177: in commit
    trans.commit(_to_root=True)
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction.commit>:2: in commit
    return target(fn, self, _to_root=_to_root)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1412: in commit
    self._prepare_impl()
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction._prepare_impl>:2: in _prepare_impl
    return target(fn, self)
           ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1386: in _prepare_impl
    self.session.flush()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4626: in flush
    self._flush(objects)
<sqlalchemy generated warned() wrapper for sqlalchemy.orm.session.Session._flush>:2: in _flush
    return target(fn, self, objects=objects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/deprecations.py:281: in warned
    return fn(*args, **kwargs)  # type: ignore[no-any-return]
           ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4769: in _flush
    with util.safe_reraise():
         ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/langhelpers.py:166: in __exit__
    raise exc_value.with_traceback(exc_tb)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4730: in _flush
    flush_context.execute()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:467: in execute
    rec.execute(self)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:643: in execute
    util.preloaded.orm_persistence._save_obj(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:84: in _save_obj
    _emit_update_statements(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:929: in _emit_update_statements
    c = connection.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) CHECK constraint failed: seats_not_negative
E   [SQL: UPDATE events SET seats_available=? WHERE events.id = ?]
E   [parameters: (-1, 1)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
_______________________ test_sold_out_event_returns_409 ________________________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: CHECK constraint failed: seats_not_negative

The above exception was the direct cause of the following exception:
tests/api/test_booking_create.py:112: in test_sold_out_event_returns_409
    response = _book(client, register_and_login()["headers"], event.id, 1)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_booking_create.py:11: in _book
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1204: in post
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/bookings/router.py:22: in book_tickets
    return service.book_tickets(db, user, event_id, data.tickets)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/bookings/service.py:21: in book_tickets
    db.commit()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2177: in commit
    trans.commit(_to_root=True)
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction.commit>:2: in commit
    return target(fn, self, _to_root=_to_root)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1412: in commit
    self._prepare_impl()
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction._prepare_impl>:2: in _prepare_impl
    return target(fn, self)
           ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1386: in _prepare_impl
    self.session.flush()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4626: in flush
    self._flush(objects)
<sqlalchemy generated warned() wrapper for sqlalchemy.orm.session.Session._flush>:2: in _flush
    return target(fn, self, objects=objects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/deprecations.py:281: in warned
    return fn(*args, **kwargs)  # type: ignore[no-any-return]
           ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4769: in _flush
    with util.safe_reraise():
         ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/langhelpers.py:166: in __exit__
    raise exc_value.with_traceback(exc_tb)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4730: in _flush
    flush_context.execute()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:467: in execute
    rec.execute(self)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:643: in execute
    util.preloaded.orm_persistence._save_obj(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:84: in _save_obj
    _emit_update_statements(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:929: in _emit_update_statements
    c = connection.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) CHECK constraint failed: seats_not_negative
E   [SQL: UPDATE events SET seats_available=? WHERE events.id = ?]
E   [parameters: (-1, 1)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
=========================== short test summary info ============================
FAILED tests/api/test_booking_create.py::test_more_tickets_than_seats_returns_409_and_seats_stay_the_same
FAILED tests/api/test_booking_create.py::test_sold_out_event_returns_409 - sq...
======================== 2 failed, 131 passed in 19.11s ========================
```

### Green
A plain check in Python. It is not safe when two people book at the same moment; step 7 proves that with a failing test and fixes it.

```python
def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
    event = get_event(db, event_id)
    if tickets > event.seats_available:
        raise ConflictError(f"Not enough seats: only {event.seats_available} left")
    event.seats_available -= tickets
    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=tickets,
        unit_price=event.ticket_price,
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 133 items

tests/api/test_admin_guard.py ....                                       [  3%]
tests/api/test_booking_create.py .............                           [ 12%]
tests/api/test_current_user.py ......                                    [ 17%]
tests/api/test_event_add_seats.py ..........                             [ 24%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_delete.py ....                                      [ 43%]
tests/api/test_event_detail.py ...                                       [ 45%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_search.py ...................                       [ 62%]
tests/api/test_event_update.py .......                                   [ 67%]
tests/api/test_health.py .                                               [ 68%]
tests/api/test_login.py ...                                              [ 70%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_model.py .....                                   [ 82%]
tests/unit/test_config.py ...                                            [ 84%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 87%]
tests/unit/test_database.py ....                                         [ 90%]
tests/unit/test_event_model.py ....                                      [ 93%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 133 passed in 18.31s =============================
```

## Step 6: started events, missing events, login

### Red
"Already started" is decided by `now < starts_at` (from the review): an event that started one second ago cannot be booked.

```python
@pytest.mark.parametrize(
    "starts_in", [timedelta(days=-1), timedelta(seconds=-1)], ids=["past", "just-started"]
)
def test_event_that_has_started_cannot_be_booked(
    client, register_and_login, make_event, db_session, starts_in
):
    event = make_event(starts_in=starts_in, seats_available=10)

    response = _book(client, register_and_login()["headers"], event.id, 1)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started"}
    assert _seats_left(db_session, event) == 10


def test_booking_a_missing_event_returns_404(client, register_and_login):
    response = _book(client, register_and_login()["headers"], 999, 1)

    assert response.status_code == 404


def test_booking_requires_login(client, make_event):
    event = make_event()

    response = client.post(f"/api/events/{event.id}/book", json={"tickets": 1})

    assert response.status_code == 401
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 137 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .............FF..                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 27%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py ....                                      [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_model.py .....                                   [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
______________ test_event_that_has_started_cannot_be_booked[past] ______________
tests/api/test_booking_create.py:128: in test_event_that_has_started_cannot_be_booked
    assert response.status_code == 409
E   assert 201 == 409
E    +  where 201 = <Response [201 Created]>.status_code
__________ test_event_that_has_started_cannot_be_booked[just-started] __________
tests/api/test_booking_create.py:128: in test_event_that_has_started_cannot_be_booked
    assert response.status_code == 409
E   assert 201 == 409
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_booking_create.py::test_event_that_has_started_cannot_be_booked[past]
FAILED tests/api/test_booking_create.py::test_event_that_has_started_cannot_be_booked[just-started]
======================== 2 failed, 135 passed in 18.65s ========================
```

Note: 404 and 401 already passed in the red run, because `get_event` and `get_current_user` from earlier phases handle them.

### Green

```python
def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
    event = get_event(db, event_id)
    if event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    if tickets > event.seats_available:
        raise ConflictError(f"Not enough seats: only {event.seats_available} left")
    event.seats_available -= tickets
    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=tickets,
        unit_price=event.ticket_price,
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 137 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 27%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py ....                                      [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_model.py .....                                   [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 137 passed in 18.77s =============================
```

## Step 7: double booking (review issue #4)

### Red
This test calls the service directly from two threads, each with its own session on the same real SQLite file. A barrier holds both bookings just after they have read the event, so both see "1 seat left" before either writes.

`backend/tests/unit/test_booking_concurrency.py`
```python
"""Two people booking the last seat at the same moment: exactly one may succeed.

Each "person" runs in its own thread with its own database session, like two
real requests. A barrier makes both read the event before either writes, which
is the exact moment a naive "read seats, then subtract" approach breaks.
"""

import threading
from decimal import Decimal

from sqlalchemy import func, select

from app.auth.models import User
from app.bookings import service
from app.bookings.models import Booking
from app.core.errors import ConflictError
from app.events.models import Event


def test_two_bookings_for_the_last_seat_only_one_succeeds(session_factory, make_event, monkeypatch):
    event = make_event(seats_available=1, ticket_price=Decimal("10.00"))
    with session_factory() as db:
        users = [User(name=f"U{i}", email=f"u{i}@example.com", hashed_password="x") for i in range(2)]
        db.add_all(users)
        db.commit()
        user_ids = [u.id for u in users]

    # Pause every booking right after it has loaded the event, until both have.
    barrier = threading.Barrier(2, timeout=5)
    real_get_event = service.get_event

    def get_event_then_wait(db, event_id):
        loaded = real_get_event(db, event_id)
        barrier.wait()
        return loaded

    monkeypatch.setattr(service, "get_event", get_event_then_wait)

    outcomes = []

    def book(user_id):
        with session_factory() as db:
            try:
                service.book_tickets(db, db.get(User, user_id), event.id, 1)
                outcomes.append("booked")
            except ConflictError:
                outcomes.append("conflict")

    threads = [threading.Thread(target=book, args=(uid,)) for uid in user_ids]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    with session_factory() as db:
        seats_left = db.scalar(select(Event.seats_available).where(Event.id == event.id))
        booking_count = db.scalar(select(func.count()).select_from(Booking))

    assert sorted(outcomes) == ["booked", "conflict"]
    assert seats_left == 0
    assert booking_count == 1
```

```
$ pytest tests/unit/test_booking_concurrency.py
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
plugins: anyio-4.16.0, cov-7.1.0
collected 1 item

tests/unit/test_booking_concurrency.py F                                 [100%]

=================================== FAILURES ===================================
____________ test_two_bookings_for_the_last_seat_only_one_succeeds _____________
tests/unit/test_booking_concurrency.py:59: in test_two_bookings_for_the_last_seat_only_one_succeeds
    assert sorted(outcomes) == ["booked", "conflict"]
E   AssertionError: assert ['booked', 'booked'] == ['booked', 'conflict']
E     
E     At index 1 diff: 'booked' != 'conflict'
E     Use -v to get more diff
=========================== short test summary info ============================
FAILED tests/unit/test_booking_concurrency.py::test_two_bookings_for_the_last_seat_only_one_succeeds
============================== 1 failed in 0.20s ===============================
```

Both threads booked the last seat: the event ended at 0 seats but with **2** bookings. That is the double-booking bug.

### Green
Replace the Python check-and-subtract with one conditional `UPDATE ... WHERE seats_available >= :tickets`, and treat "no row changed" as not enough seats. This is the plan from the roadmap's risk table.

```python
def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
    event = get_event(db, event_id)
    if event.starts_at <= utc_now():
        raise ConflictError("Event has already started")
    # Take the seats with ONE conditional UPDATE. The database checks "enough
    # seats?" and subtracts in a single step, so two requests cannot both take
    # the last seat. If no row changed, there were not enough seats.
    taken = db.execute(
        update(Event)
        .where(Event.id == event.id, Event.seats_available >= tickets)
        .values(seats_available=Event.seats_available - tickets)
    )
    if taken.rowcount == 0:
        db.rollback()
        db.refresh(event)
        raise ConflictError(f"Not enough seats: only {event.seats_available} left")
    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=tickets,
        unit_price=event.ticket_price,
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 138 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py ....                                      [ 44%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 68%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 78%]
tests/unit/test_booking_concurrency.py .                                 [ 79%]
tests/unit/test_booking_model.py .....                                   [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 86%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 138 passed in 20.70s =============================
```

To check the test is not flaky, I ran it 30 times in a row: passed 30 of 30 runs.

## Step 8: delete blocked by confirmed bookings (decision 3, moved here from Phase 2)

### Red
An event with only **cancelled** bookings can still be deleted. Those cancelled bookings are removed with it, because a booking cannot point at an event that no longer exists.

```python
def _book_one(client, register_and_login, event):
    headers = register_and_login()["headers"]
    return client.post(f"/api/events/{event.id}/book", json={"tickets": 1}, headers=headers).json()


def test_event_with_confirmed_bookings_cannot_be_deleted(
    client, admin_headers, register_and_login, make_event
):
    event = make_event()
    _book_one(client, register_and_login, event)

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has confirmed bookings and cannot be deleted"}
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 200


def test_event_with_only_cancelled_bookings_can_be_deleted(
    client, admin_headers, register_and_login, make_event, db_session
):
    from sqlalchemy import update

    from app.bookings.models import Booking

    event = make_event()
    _book_one(client, register_and_login, event)
    db_session.execute(update(Booking).values(status="cancelled"))
    db_session.commit()

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 204
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 140 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 41%]
tests/api/test_event_delete.py ....FF                                    [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py .....                                   [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_____________ test_event_with_confirmed_bookings_cannot_be_deleted _____________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: FOREIGN KEY constraint failed

The above exception was the direct cause of the following exception:
tests/api/test_event_delete.py:50: in test_event_with_confirmed_bookings_cannot_be_deleted
    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1311: in delete
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/events/router.py:52: in delete_event
    service.delete_event(db, event_id)
app/events/service.py:57: in delete_event
    db.commit()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2177: in commit
    trans.commit(_to_root=True)
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction.commit>:2: in commit
    return target(fn, self, _to_root=_to_root)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1412: in commit
    self._prepare_impl()
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction._prepare_impl>:2: in _prepare_impl
    return target(fn, self)
           ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1386: in _prepare_impl
    self.session.flush()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4626: in flush
    self._flush(objects)
<sqlalchemy generated warned() wrapper for sqlalchemy.orm.session.Session._flush>:2: in _flush
    return target(fn, self, objects=objects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/deprecations.py:281: in warned
    return fn(*args, **kwargs)  # type: ignore[no-any-return]
           ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4769: in _flush
    with util.safe_reraise():
         ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/langhelpers.py:166: in __exit__
    raise exc_value.with_traceback(exc_tb)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4730: in _flush
    flush_context.execute()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:467: in execute
    rec.execute(self)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:680: in execute
    util.preloaded.orm_persistence._delete_obj(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:192: in _delete_obj
    _emit_delete_statements(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:1488: in _emit_delete_statements
    c = connection.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) FOREIGN KEY constraint failed
E   [SQL: DELETE FROM events WHERE events.id = ?]
E   [parameters: (1,)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
____________ test_event_with_only_cancelled_bookings_can_be_deleted ____________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: FOREIGN KEY constraint failed

The above exception was the direct cause of the following exception:
tests/api/test_event_delete.py:69: in test_event_with_only_cancelled_bookings_can_be_deleted
    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1311: in delete
    return self.request(
.venv/lib/python3.13/site-packages/starlette/testclient.py:518: in request
    return super().request(
.venv/lib/python3.13/site-packages/httpx2/_client.py:794: in request
    return self.send(request, auth=auth, follow_redirects=follow_redirects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:991: in send
    raise exc
.venv/lib/python3.13/site-packages/httpx2/_client.py:985: in send
    response.read()
.venv/lib/python3.13/site-packages/httpx2/_models.py:891: in read
    self._content = b"".join(self.iter_bytes())
                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:907: in iter_bytes
    for raw_bytes in self.iter_raw():
                     ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_models.py:962: in iter_raw
    for raw_stream_bytes in self.stream:
                            ^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:138: in __iter__
    yield from self._stream
.venv/lib/python3.13/site-packages/starlette/testclient.py:384: in iter_body
    exit_stack.close()
/usr/local/lib/python3.13/contextlib.py:627: in close
    self.__exit__(None, None, None)
/usr/local/lib/python3.13/contextlib.py:619: in __exit__
    raise exc
/usr/local/lib/python3.13/contextlib.py:604: in __exit__
    if cb(*exc_details):
       ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:399: in close_app
    raise exception
.venv/lib/python3.13/site-packages/anyio/from_thread.py:272: in _call_func
    retval = await retval_or_awaitable
             ^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/starlette/testclient.py:366: in run_app
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/applications.py:1222: in __call__
    await super().__call__(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/applications.py:96: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:186: in __call__
    raise exc
.venv/lib/python3.13/site-packages/starlette/middleware/errors.py:164: in __call__
    await self.app(scope, receive, _send)
.venv/lib/python3.13/site-packages/fastapi/telemetry/_asgi.py:164: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/_body_limit.py:80: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/middleware/exceptions.py:63: in __call__
    await wrap_app_handling_exceptions(self.app, conn)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/middleware/asyncexitstack.py:18: in __call__
    await self.app(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/routing.py:683: in __call__
    await self.middleware_stack(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:2965: in app
    await route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1922: in handle
    await self.original_router.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:3051: in handle
    await included_router._handle_selected(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1951: in _handle_selected
    await original_route.handle(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:1379: in handle
    await effective_context.app(scope, receive, send)
.venv/lib/python3.13/site-packages/fastapi/routing.py:179: in app
    await wrap_app_handling_exceptions(app, request)(scope, receive, send)
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:53: in wrapped_app
    raise exc
.venv/lib/python3.13/site-packages/starlette/_exception_handler.py:42: in wrapped_app
    await app(scope, receive, sender)
.venv/lib/python3.13/site-packages/fastapi/routing.py:165: in app
    response = await f(request)
               ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/routing.py:769: in app
    raw_response = await run_endpoint_function(
.venv/lib/python3.13/site-packages/fastapi/routing.py:390: in run_endpoint_function
    return await run_in_threadpool(
.venv/lib/python3.13/site-packages/starlette/concurrency.py:34: in run_in_threadpool
    return await anyio.to_thread.run_sync(func)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/to_thread.py:65: in run_sync
    return await get_async_backend().run_sync_in_worker_thread(
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:2779: in run_sync_in_worker_thread
    return await future
           ^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/anyio/_backends/_asyncio.py:1124: in run
    result = context.run(func, *args)
             ^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/fastapi/telemetry/_api.py:251: in _run_sync_endpoint
    return function(**arguments)
           ^^^^^^^^^^^^^^^^^^^^^
app/events/router.py:52: in delete_event
    service.delete_event(db, event_id)
app/events/service.py:57: in delete_event
    db.commit()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:2177: in commit
    trans.commit(_to_root=True)
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction.commit>:2: in commit
    return target(fn, self, _to_root=_to_root)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1412: in commit
    self._prepare_impl()
<sqlalchemy generated _go() wrapper for sqlalchemy.orm.session.SessionTransaction._prepare_impl>:2: in _prepare_impl
    return target(fn, self)
           ^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/state_changes.py:137: in _go
    ret_value = fn(self, *arg, **kw)
                ^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:1386: in _prepare_impl
    self.session.flush()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4626: in flush
    self._flush(objects)
<sqlalchemy generated warned() wrapper for sqlalchemy.orm.session.Session._flush>:2: in _flush
    return target(fn, self, objects=objects)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/deprecations.py:281: in warned
    return fn(*args, **kwargs)  # type: ignore[no-any-return]
           ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4769: in _flush
    with util.safe_reraise():
         ^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/sqlalchemy/util/langhelpers.py:166: in __exit__
    raise exc_value.with_traceback(exc_tb)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/session.py:4730: in _flush
    flush_context.execute()
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:467: in execute
    rec.execute(self)
.venv/lib/python3.13/site-packages/sqlalchemy/orm/unitofwork.py:680: in execute
    util.preloaded.orm_persistence._delete_obj(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:192: in _delete_obj
    _emit_delete_statements(
.venv/lib/python3.13/site-packages/sqlalchemy/orm/persistence.py:1488: in _emit_delete_statements
    c = connection.execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1494: in execute
    return meth(
.venv/lib/python3.13/site-packages/sqlalchemy/sql/elements.py:534: in _execute_on_connection
    return connection._execute_clauseelement(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1714: in _execute_clauseelement
    ret = self._execute_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1868: in _execute_context
    return self._exec_single_context(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1996: in _exec_single_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) FOREIGN KEY constraint failed
E   [SQL: DELETE FROM events WHERE events.id = ?]
E   [parameters: (1,)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
=========================== short test summary info ============================
FAILED tests/api/test_event_delete.py::test_event_with_confirmed_bookings_cannot_be_deleted
FAILED tests/api/test_event_delete.py::test_event_with_only_cancelled_bookings_can_be_deleted
======================== 2 failed, 138 passed in 20.22s ========================
```

The red run shows the foreign key from Phase 0 doing its job: SQLite refused to delete an event that bookings still point at (but as a 500 error, not a clear message).

### Green

```python
def delete_event(db: Session, event_id: int) -> None:
    event = get_event(db, event_id)
    has_confirmed = exists().where(Booking.event_id == event_id, Booking.status == "confirmed")
    if db.scalar(select(has_confirmed)):
        raise ConflictError("Event has confirmed bookings and cannot be deleted")
    # Only cancelled bookings are left; they go with the event.
    db.execute(delete(Booking).where(Booking.event_id == event_id))
    db.delete(event)
    db.commit()
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 140 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 41%]
tests/api/test_event_delete.py ......                                    [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py .....                                   [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 140 passed in 19.46s =============================
```

## Refactor
With every test green, two clean-ups (no behaviour change):

1. **No more magic status strings.** `"confirmed"` and `"cancelled"` were typed by hand in three places. They now come from one `BookingStatus` enum, which also builds the database check constraint, so a typo can no longer slip in.
2. **`book_tickets` reads as a list of steps.** The seat-taking `UPDATE` moved into its own `_take_seats` function with the explanation attached, so `book_tickets` now reads: load event, check it has not started, take seats, save booking.

```diff
diff --git a/backend/app/bookings/models.py b/backend/app/bookings/models.py
index 9e755a9..b1b5775 100644
--- a/backend/app/bookings/models.py
+++ b/backend/app/bookings/models.py
@@ -2,6 +2,7 @@
 
 from datetime import datetime
 from decimal import Decimal
+from enum import StrEnum
 
 from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String
 from sqlalchemy.orm import Mapped, mapped_column
@@ -10,11 +11,19 @@ from app.core.database import Base
 from app.core.time import UTCDateTime, utc_now
 
 
+class BookingStatus(StrEnum):
+    CONFIRMED = "confirmed"
+    CANCELLED = "cancelled"
+
+
+_STATUS_VALUES = ", ".join(f"'{status}'" for status in BookingStatus)
+
+
 class Booking(Base):
     __tablename__ = "bookings"
     __table_args__ = (
         CheckConstraint("tickets >= 1", name="at_least_one_ticket"),
-        CheckConstraint("status IN ('confirmed', 'cancelled')", name="known_status"),
+        CheckConstraint(f"status IN ({_STATUS_VALUES})", name="known_status"),
     )
 
     id: Mapped[int] = mapped_column(primary_key=True)
@@ -25,6 +34,6 @@ class Booking(Base):
     # not affect bookings that were already made.
     unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
     total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
-    status: Mapped[str] = mapped_column(String(20), default="confirmed")
+    status: Mapped[str] = mapped_column(String(20), default=BookingStatus.CONFIRMED)
     booked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
     cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime, default=None)
diff --git a/backend/app/bookings/service.py b/backend/app/bookings/service.py
index a09ca97..d90ec14 100644
--- a/backend/app/bookings/service.py
+++ b/backend/app/bookings/service.py
@@ -11,13 +11,13 @@ from app.events.models import Event
 from app.events.service import get_event
 
 
-def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
-    event = get_event(db, event_id)
-    if event.starts_at <= utc_now():
-        raise ConflictError("Event has already started")
-    # Take the seats with ONE conditional UPDATE. The database checks "enough
-    # seats?" and subtracts in a single step, so two requests cannot both take
-    # the last seat. If no row changed, there were not enough seats.
+def _take_seats(db: Session, event: Event, tickets: int) -> None:
+    """Subtract seats with ONE conditional UPDATE, or raise ConflictError.
+
+    The database checks "enough seats?" and subtracts in a single step, so two
+    requests cannot both take the last seat. If no row changed, there were not
+    enough seats, and nothing was changed.
+    """
     taken = db.execute(
         update(Event)
         .where(Event.id == event.id, Event.seats_available >= tickets)
@@ -27,6 +27,14 @@ def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Bookin
         db.rollback()
         db.refresh(event)
         raise ConflictError(f"Not enough seats: only {event.seats_available} left")
+
+
+def book_tickets(db: Session, user: User, event_id: int, tickets: int) -> Booking:
+    """Book tickets for a user. The seat change and the booking are saved together."""
+    event = get_event(db, event_id)
+    if event.starts_at <= utc_now():
+        raise ConflictError("Event has already started")
+    _take_seats(db, event, tickets)
     booking = Booking(
         user_id=user.id,
         event_id=event.id,
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index cc5f936..6485ba9 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -3,7 +3,7 @@
 from sqlalchemy import delete, exists, select, update
 from sqlalchemy.orm import Session
 
-from app.bookings.models import Booking
+from app.bookings.models import Booking, BookingStatus
 from app.core.errors import ConflictError, NotFoundError
 from app.core.time import utc_now
 from app.events.models import Event
@@ -55,7 +55,9 @@ def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
 
 def delete_event(db: Session, event_id: int) -> None:
     event = get_event(db, event_id)
-    has_confirmed = exists().where(Booking.event_id == event_id, Booking.status == "confirmed")
+    has_confirmed = exists().where(
+        Booking.event_id == event_id, Booking.status == BookingStatus.CONFIRMED
+    )
     if db.scalar(select(has_confirmed)):
         raise ConflictError("Event has confirmed bookings and cannot be deleted")
     # Only cancelled bookings are left; they go with the event.
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 140 items

tests/api/test_admin_guard.py ....                                       [  2%]
tests/api/test_booking_create.py .................                       [ 15%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_add_seats.py ..........                             [ 26%]
tests/api/test_event_create.py .....................                     [ 41%]
tests/api/test_event_delete.py ......                                    [ 45%]
tests/api/test_event_detail.py ...                                       [ 47%]
tests/api/test_event_list.py ...                                         [ 50%]
tests/api/test_event_search.py ...................                       [ 63%]
tests/api/test_event_update.py .......                                   [ 68%]
tests/api/test_health.py .                                               [ 69%]
tests/api/test_login.py ...                                              [ 71%]
tests/api/test_register.py ...........                                   [ 79%]
tests/unit/test_booking_concurrency.py .                                 [ 80%]
tests/unit/test_booking_model.py .....                                   [ 83%]
tests/unit/test_config.py ...                                            [ 85%]
tests/unit/test_create_admin.py ..                                       [ 87%]
tests/unit/test_create_admin_script.py ..                                [ 88%]
tests/unit/test_database.py ....                                         [ 91%]
tests/unit/test_event_model.py ....                                      [ 94%]
tests/unit/test_security.py ...                                          [ 96%]
tests/unit/test_time.py ...                                              [ 98%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 140 passed in 19.01s =============================
```

## Commits (exactly three, as requested)

Before committing the tests on their own, I removed the Phase 4 code and ran them, to confirm the `test:` commit really is red:

```
collected 117 items / 3 errors
ERROR tests/api/test_booking_create.py
ERROR tests/unit/test_booking_concurrency.py
ERROR tests/unit/test_booking_model.py
!!!!!!!!!!!!!!!!!!! Interrupted: 3 errors during collection !!!!!!!!!!!!!!!!!!!!
============================== 3 errors in 0.12s ===============================
```

```
fbaed1f test: specify ticket booking, seat safety and delete protection
022f391 feat: book tickets with atomic seat updates
598abb6 refactor: name booking statuses and isolate the seat update
```

## Final full run with coverage

```
================================ tests coverage ================================
_______________ coverage: platform linux, python 3.13.18-final-0 _______________

Name                       Stmts   Miss  Cover   Missing
--------------------------------------------------------
app/__init__.py                0      0   100%
app/auth/__init__.py           0      0   100%
app/auth/models.py            13      0   100%
app/auth/router.py            18      0   100%
app/auth/schemas.py           21      0   100%
app/auth/service.py           25      0   100%
app/bookings/__init__.py       0      0   100%
app/bookings/models.py        23      0   100%
app/bookings/router.py        11      0   100%
app/bookings/schemas.py       17      0   100%
app/bookings/service.py       24      0   100%
app/core/__init__.py           0      0   100%
app/core/config.py             8      0   100%
app/core/database.py          20      4    80%   38-42
app/core/dependencies.py      18      0   100%
app/core/errors.py            13      0   100%
app/core/security.py          22      0   100%
app/core/time.py              18      0   100%
app/events/__init__.py         0      0   100%
app/events/models.py          18      0   100%
app/events/router.py          31      0   100%
app/events/schemas.py         51      0   100%
app/events/service.py         70      0   100%
app/main.py                   23      0   100%
--------------------------------------------------------
TOTAL                        444      4    99%
============================= 140 passed in 21.54s =============================
```

`core/time.py` is now fully covered (`cancelled_at` is the first nullable datetime). The only uncovered lines are the production `get_db`, which tests replace on purpose.

## Smoke test against the real server

```
$ POST /api/events/1/book {"tickets": 3}
{"id":1,"user_id":2,"event_id":1,"tickets":3,"unit_price":"199.99","total_price":"599.97","status":"confirmed","booked_at":"2026-12-12T11:42:46.785006Z","cancelled_at":null}  -> 201
$ POST /api/events/1/book {"tickets": 1}   (sold out)
{"detail":"Not enough seats: only 0 left"}  -> 409
$ POST /api/events/1/book {"tickets": "2"}
  -> 422
$ DELETE /api/events/1   (has a confirmed booking)
{"detail":"Event has confirmed bookings and cannot be deleted"}  -> 409
```
