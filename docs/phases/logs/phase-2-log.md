# Phase 2 log: event management

Every step is shown in the order it happened. Test output is copied from the real runs.

## Step 1: Event model

### Red
The `events` table from the data model. The database itself must reject a duplicate code, negative seats and a negative price, as a last line of defence behind the API checks.

`backend/tests/unit/test_event_model.py`
```python
"""The events table: unique code, exact prices, aware start times, no negative seats or prices."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy.exc import IntegrityError

from app.events.models import Event


def _make_event(**overrides):
    data = {
        "event_code": "ROCK24",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": datetime(2027, 1, 10, 14, 0, tzinfo=timezone.utc),
        "ticket_price": Decimal("199.99"),
        "seats_available": 100,
    }
    data.update(overrides)
    return Event(**data)


def _save(db_session, event):
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)
    return event


def test_event_round_trips_with_exact_price_and_aware_start(db_session):
    event = _save(db_session, _make_event())

    assert event.id is not None
    assert event.ticket_price == Decimal("199.99")
    assert event.starts_at == datetime(2027, 1, 10, 14, 0, tzinfo=timezone.utc)
    assert event.created_at.utcoffset() == timedelta(0)


def test_duplicate_event_code_is_rejected_by_the_database(db_session):
    _save(db_session, _make_event())

    db_session.add(_make_event(name="Another Night"))
    with pytest.raises(IntegrityError):
        db_session.commit()


@pytest.mark.parametrize(
    "overrides",
    [{"seats_available": -1}, {"ticket_price": Decimal("-0.01")}],
    ids=["negative-seats", "negative-price"],
)
def test_negative_seats_or_price_are_rejected_by_the_database(db_session, overrides):
    db_session.add(_make_event(**overrides))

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
collected 44 items / 1 error

==================================== ERRORS ====================================
_______________ ERROR collecting tests/unit/test_event_model.py ________________
ImportError while importing test module 'backend/tests/unit/test_event_model.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_event_model.py:9: in <module>
    from app.events.models import Event
E   ModuleNotFoundError: No module named 'app.events.models'
=========================== short test summary info ============================
ERROR tests/unit/test_event_model.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.10s ===============================
```

**Commit** [`8a633e1`](https://github.com/Rajat6110/event-booking-tdd-system/commit/8a633e1): `test: events have unique code, exact price and non-negative seats (red)`

### Green

`backend/app/events/models.py`
```python
"""The Event table."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.time import UTCDateTime, utc_now


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("seats_available >= 0", name="seats_not_negative"),
        CheckConstraint("ticket_price >= 0", name="price_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    venue: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(20))
    starts_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    ticket_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    seats_available: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 48 items

tests/api/test_admin_guard.py ....                                       [  8%]
tests/api/test_current_user.py ......                                    [ 20%]
tests/api/test_health.py .                                               [ 22%]
tests/api/test_login.py ...                                              [ 29%]
tests/api/test_register.py ...........                                   [ 52%]
tests/unit/test_config.py ...                                            [ 58%]
tests/unit/test_create_admin.py ..                                       [ 62%]
tests/unit/test_create_admin_script.py ..                                [ 66%]
tests/unit/test_database.py ....                                         [ 75%]
tests/unit/test_event_model.py ....                                      [ 83%]
tests/unit/test_security.py ...                                          [ 89%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 48 passed in 3.87s ==============================
```

**Commit** [`c7689fa`](https://github.com/Rajat6110/event-booking-tdd-system/commit/c7689fa): `feat: add Event model (green)`

## Step 2: admin creates an event

### Red
A new `admin_headers` fixture logs in an admin made with `create_admin_user`. Prices travel as strings like `"199.99"` in JSON, so they stay exact (no floating point).

Added to `backend/tests/conftest.py`:
```python
def admin_headers(client, db_session):
    """Authorization headers for an admin made the only allowed way: create_admin_user."""
    from app.auth.service import create_admin_user

    create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")
    login = client.post(
        "/api/auth/login", json={"email": "root@example.com", "password": "adm1n-pass"}
    ).json()
    return {"Authorization": f"Bearer {login['access_token']}"}
```

`backend/tests/api/test_event_create.py`
```python
"""POST /api/events lets an admin add an event."""

from datetime import datetime, timedelta

from app.core.time import utc_now

EVENTS_URL = "/api/events"


def event_payload(**overrides):
    starts_at = (utc_now() + timedelta(days=30)).replace(microsecond=0)
    data = {
        "event_code": "ROCK24",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": starts_at.isoformat(),
        "ticket_price": "199.99",
        "seats_available": 100,
    }
    data.update(overrides)
    return data


def test_admin_creates_an_event_and_gets_every_field_back(client, admin_headers):
    payload = event_payload()

    response = client.post(EVENTS_URL, json=payload, headers=admin_headers)

    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["event_code"] == "ROCK24"
    assert body["name"] == "Rock Night"
    assert body["venue"] == "City Arena"
    assert body["category"] == "concert"
    assert datetime.fromisoformat(body["starts_at"]) == datetime.fromisoformat(payload["starts_at"])
    assert body["ticket_price"] == "199.99"
    assert body["seats_available"] == 100
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 49 items

tests/api/test_admin_guard.py ....                                       [  8%]
tests/api/test_current_user.py ......                                    [ 20%]
tests/api/test_event_create.py F                                         [ 22%]
tests/api/test_health.py .                                               [ 24%]
tests/api/test_login.py ...                                              [ 30%]
tests/api/test_register.py ...........                                   [ 53%]
tests/unit/test_config.py ...                                            [ 59%]
tests/unit/test_create_admin.py ..                                       [ 63%]
tests/unit/test_create_admin_script.py ..                                [ 67%]
tests/unit/test_database.py ....                                         [ 75%]
tests/unit/test_event_model.py ....                                      [ 83%]
tests/unit/test_security.py ...                                          [ 89%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________ test_admin_creates_an_event_and_gets_every_field_back _____________
tests/api/test_event_create.py:30: in test_admin_creates_an_event_and_gets_every_field_back
    assert response.status_code == 201
E   assert 404 == 201
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_create.py::test_admin_creates_an_event_and_gets_every_field_back
========================= 1 failed, 48 passed in 4.32s =========================
```

**Commit** [`9475c68`](https://github.com/Rajat6110/event-booking-tdd-system/commit/9475c68): `test: admin creates an event (red)`


### Green
Schemas, service and router for events, plugged into `main.py`. On purpose, the route is **not** admin-only yet: no test demands it, and the next red test will. Field validation also comes in its own red/green steps.

`backend/app/events/schemas.py`
```python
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
```

`backend/app/events/service.py`
```python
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
```

`backend/app/events/router.py`
```python
"""HTTP endpoints for events. Thin: they only call the service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.events import service
from app.events.schemas import EventCreate, EventOut

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(data: EventCreate, db: Session = Depends(get_db)):
    return service.create_event(db, data)
```

```diff
diff --git a/backend/app/main.py b/backend/app/main.py
index 66d12e0..feb6fba 100644
--- a/backend/app/main.py
+++ b/backend/app/main.py
@@ -8,6 +8,7 @@ from fastapi.responses import JSONResponse
 from app.auth.router import router as auth_router
 from app.core.database import Base, engine
 from app.core.errors import AppError
+from app.events.router import router as events_router
 
 
 @asynccontextmanager
@@ -21,6 +22,7 @@ async def lifespan(_app: FastAPI):
 
 app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
 app.include_router(auth_router)
+app.include_router(events_router)
 
 
 @app.exception_handler(AppError)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 49 items

tests/api/test_admin_guard.py ....                                       [  8%]
tests/api/test_current_user.py ......                                    [ 20%]
tests/api/test_event_create.py .                                         [ 22%]
tests/api/test_health.py .                                               [ 24%]
tests/api/test_login.py ...                                              [ 30%]
tests/api/test_register.py ...........                                   [ 53%]
tests/unit/test_config.py ...                                            [ 59%]
tests/unit/test_create_admin.py ..                                       [ 63%]
tests/unit/test_create_admin_script.py ..                                [ 67%]
tests/unit/test_database.py ....                                         [ 75%]
tests/unit/test_event_model.py ....                                      [ 83%]
tests/unit/test_security.py ...                                          [ 89%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 49 passed in 4.14s ==============================
```

**Commit** [`3bb5aae`](https://github.com/Rajat6110/event-booking-tdd-system/commit/3bb5aae): `feat: create events (green)`

## Step 3: only admins create events

### Red

```python
def test_normal_user_cannot_create_events(client, register_and_login):
    headers = register_and_login()["headers"]

    response = client.post(EVENTS_URL, json=event_payload(), headers=headers)

    assert response.status_code == 403


def test_creating_an_event_requires_login(client):
    response = client.post(EVENTS_URL, json=event_payload())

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
collected 51 items

tests/api/test_admin_guard.py ....                                       [  7%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_create.py .FF                                       [ 25%]
tests/api/test_health.py .                                               [ 27%]
tests/api/test_login.py ...                                              [ 33%]
tests/api/test_register.py ...........                                   [ 54%]
tests/unit/test_config.py ...                                            [ 60%]
tests/unit/test_create_admin.py ..                                       [ 64%]
tests/unit/test_create_admin_script.py ..                                [ 68%]
tests/unit/test_database.py ....                                         [ 76%]
tests/unit/test_event_model.py ....                                      [ 84%]
tests/unit/test_security.py ...                                          [ 90%]
tests/unit/test_time.py ...                                              [ 96%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________________ test_normal_user_cannot_create_events _____________________
tests/api/test_event_create.py:47: in test_normal_user_cannot_create_events
    assert response.status_code == 403
E   assert 201 == 403
E    +  where 201 = <Response [201 Created]>.status_code
____________________ test_creating_an_event_requires_login _____________________
tests/api/test_event_create.py:53: in test_creating_an_event_requires_login
    assert response.status_code == 401
E   assert 201 == 401
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_create.py::test_normal_user_cannot_create_events
FAILED tests/api/test_event_create.py::test_creating_an_event_requires_login
========================= 2 failed, 49 passed in 4.75s =========================
```

**Commit** [`3c7959a`](https://github.com/Rajat6110/event-booking-tdd-system/commit/3c7959a): `test: only admins can create events (red)`

### Green

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index d6b3fed..6e75fe8 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -3,7 +3,9 @@
 from fastapi import APIRouter, Depends, status
 from sqlalchemy.orm import Session
 
+from app.auth.models import User
 from app.core.database import get_db
+from app.core.dependencies import require_admin
 from app.events import service
 from app.events.schemas import EventCreate, EventOut
 
@@ -11,5 +13,9 @@ router = APIRouter(prefix="/api/events", tags=["events"])
 
 
 @router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
-def create_event(data: EventCreate, db: Session = Depends(get_db)):
+def create_event(
+    data: EventCreate,
+    db: Session = Depends(get_db),
+    _admin: User = Depends(require_admin),
+):
     return service.create_event(db, data)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 51 items

tests/api/test_admin_guard.py ....                                       [  7%]
tests/api/test_current_user.py ......                                    [ 19%]
tests/api/test_event_create.py ...                                       [ 25%]
tests/api/test_health.py .                                               [ 27%]
tests/api/test_login.py ...                                              [ 33%]
tests/api/test_register.py ...........                                   [ 54%]
tests/unit/test_config.py ...                                            [ 60%]
tests/unit/test_create_admin.py ..                                       [ 64%]
tests/unit/test_create_admin_script.py ..                                [ 68%]
tests/unit/test_database.py ....                                         [ 76%]
tests/unit/test_event_model.py ....                                      [ 84%]
tests/unit/test_security.py ...                                          [ 90%]
tests/unit/test_time.py ...                                              [ 96%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 51 passed in 4.26s ==============================
```

**Commit** [`a9529ab`](https://github.com/Rajat6110/event-booking-tdd-system/commit/a9529ab): `feat: restrict event creation to admins (green)`

## Step 4: duplicate event codes (decision 4: trim and ignore case)

### Red

```python
def test_duplicate_event_code_returns_409_with_a_clear_message(client, admin_headers):
    client.post(EVENTS_URL, json=event_payload(), headers=admin_headers)

    response = client.post(EVENTS_URL, json=event_payload(name="Other"), headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event code already exists"}


def test_event_codes_are_trimmed_and_uppercased(client, admin_headers):
    response = client.post(EVENTS_URL, json=event_payload(event_code="  rock24 "), headers=admin_headers)

    assert response.status_code == 201
    assert response.json()["event_code"] == "ROCK24"


def test_duplicate_check_ignores_case_and_spaces(client, admin_headers):
    client.post(EVENTS_URL, json=event_payload(event_code="ROCK24"), headers=admin_headers)

    response = client.post(EVENTS_URL, json=event_payload(event_code=" rock24"), headers=admin_headers)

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
collected 54 items

tests/api/test_admin_guard.py ....                                       [  7%]
tests/api/test_current_user.py ......                                    [ 18%]
tests/api/test_event_create.py ...FFF                                    [ 29%]
tests/api/test_health.py .                                               [ 31%]
tests/api/test_login.py ...                                              [ 37%]
tests/api/test_register.py ...........                                   [ 57%]
tests/unit/test_config.py ...                                            [ 62%]
tests/unit/test_create_admin.py ..                                       [ 66%]
tests/unit/test_create_admin_script.py ..                                [ 70%]
tests/unit/test_database.py ....                                         [ 77%]
tests/unit/test_event_model.py ....                                      [ 85%]
tests/unit/test_security.py ...                                          [ 90%]
tests/unit/test_time.py ...                                              [ 96%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
__________ test_duplicate_event_code_returns_409_with_a_clear_message __________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: UNIQUE constraint failed: events.event_code

The above exception was the direct cause of the following exception:
tests/api/test_event_create.py:59: in test_duplicate_event_code_returns_409_with_a_clear_message
    response = client.post(EVENTS_URL, json=event_payload(name="Other"), headers=admin_headers)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/events/router.py:21: in create_event
    return service.create_event(db, data)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/events/service.py:12: in create_event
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
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) UNIQUE constraint failed: events.event_code
E   [SQL: INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)]
E   [parameters: ('ROCK24', 'Other', 'City Arena', 'concert', '2027-01-11 11:02:13.000000', 199.99, 100, '2026-12-12 11:02:13.557317')]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
_________________ test_event_codes_are_trimmed_and_uppercased __________________
tests/api/test_event_create.py:69: in test_event_codes_are_trimmed_and_uppercased
    assert response.json()["event_code"] == "ROCK24"
E   AssertionError: assert '  rock24 ' == 'ROCK24'
E     
E     - ROCK24
E     +   rock24
_________________ test_duplicate_check_ignores_case_and_spaces _________________
tests/api/test_event_create.py:77: in test_duplicate_check_ignores_case_and_spaces
    assert response.status_code == 409
E   assert 201 == 409
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_create.py::test_duplicate_event_code_returns_409_with_a_clear_message
FAILED tests/api/test_event_create.py::test_event_codes_are_trimmed_and_uppercased
FAILED tests/api/test_event_create.py::test_duplicate_check_ignores_case_and_spaces
========================= 3 failed, 51 passed in 5.73s =========================
```

**Commit** [`d2a24d2`](https://github.com/Rajat6110/event-booking-tdd-system/commit/d2a24d2): `test: duplicate event code returns 409, ignoring case and spaces (red)`

### Green
The schema normalises the code (trim, uppercase), so the existing unique check works for every spelling.

```diff
diff --git a/backend/app/events/schemas.py b/backend/app/events/schemas.py
index 4067305..7bb32aa 100644
--- a/backend/app/events/schemas.py
+++ b/backend/app/events/schemas.py
@@ -2,12 +2,16 @@
 
 from datetime import datetime
 from decimal import Decimal
+from typing import Annotated
 
-from pydantic import BaseModel, ConfigDict
+from pydantic import AfterValidator, BaseModel, ConfigDict
+
+# "rock24 " and "ROCK24" are the same event code.
+EventCode = Annotated[str, AfterValidator(lambda code: code.strip().upper())]
 
 
 class EventCreate(BaseModel):
-    event_code: str
+    event_code: EventCode
     name: str
     venue: str
     category: str
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index 2212252..a2d1875 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -1,12 +1,19 @@
 """Business rules for events."""
 
+from sqlalchemy import select
 from sqlalchemy.orm import Session
 
+from app.core.errors import ConflictError
 from app.events.models import Event
 from app.events.schemas import EventCreate
 
+CODE_TAKEN = "Event code already exists"
+
 
 def create_event(db: Session, data: EventCreate) -> Event:
+    if db.scalar(select(Event).where(Event.event_code == data.event_code)) is not None:
+        raise ConflictError(CODE_TAKEN)
+
     event = Event(**data.model_dump())
     db.add(event)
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
collected 54 items

tests/api/test_admin_guard.py ....                                       [  7%]
tests/api/test_current_user.py ......                                    [ 18%]
tests/api/test_event_create.py ......                                    [ 29%]
tests/api/test_health.py .                                               [ 31%]
tests/api/test_login.py ...                                              [ 37%]
tests/api/test_register.py ...........                                   [ 57%]
tests/unit/test_config.py ...                                            [ 62%]
tests/unit/test_create_admin.py ..                                       [ 66%]
tests/unit/test_create_admin_script.py ..                                [ 70%]
tests/unit/test_database.py ....                                         [ 77%]
tests/unit/test_event_model.py ....                                      [ 85%]
tests/unit/test_security.py ...                                          [ 90%]
tests/unit/test_time.py ...                                              [ 96%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 54 passed in 5.00s ==============================
```

**Commit** [`042695c`](https://github.com/Rajat6110/event-booking-tdd-system/commit/042695c): `feat: reject duplicate event codes (green)`

## Step 5: event validation

### Red
Empty or blank text, an unknown category, a negative price or seat count, a price with more than 2 decimals, a fractional seat count, a start time without a time zone, and a start time in the past (decision 5) all give 422. The four PDF categories are accepted. Two additions beyond the roadmap: 3-decimal prices (the column only keeps 2, so `199.999` would be silently rounded) and start times without a time zone (we can't know which zone was meant).

```python
def _past():
    return (utc_now() - timedelta(minutes=1)).isoformat()


@pytest.mark.parametrize(
    "overrides",
    [
        {"name": ""},
        {"name": "   "},
        {"venue": ""},
        {"event_code": "  "},
        {"category": "opera"},
        {"ticket_price": "-1.00"},
        {"ticket_price": "199.999"},
        {"seats_available": -1},
        {"seats_available": 2.5},
        {"starts_at": "2030-01-10T19:30:00"},
        {"starts_at": _past()},
    ],
    ids=[
        "empty-name",
        "blank-name",
        "empty-venue",
        "blank-code",
        "unknown-category",
        "negative-price",
        "price-with-3-decimals",
        "negative-seats",
        "decimal-seats",
        "start-without-timezone",
        "start-in-the-past",
    ],
)
def test_invalid_event_returns_422(client, admin_headers, overrides):
    response = client.post(EVENTS_URL, json=event_payload(**overrides), headers=admin_headers)

    assert response.status_code == 422


@pytest.mark.parametrize("category", ["concert", "conference", "sports", "theatre"])
def test_every_allowed_category_is_accepted(client, admin_headers, category):
    response = client.post(
        EVENTS_URL, json=event_payload(category=category, event_code=category), headers=admin_headers
    )

    assert response.status_code == 201
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 69 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 14%]
tests/api/test_event_create.py ......FFFFFFFF.FF....                     [ 44%]
tests/api/test_health.py .                                               [ 46%]
tests/api/test_login.py ...                                              [ 50%]
tests/api/test_register.py ...........                                   [ 66%]
tests/unit/test_config.py ...                                            [ 71%]
tests/unit/test_create_admin.py ..                                       [ 73%]
tests/unit/test_create_admin_script.py ..                                [ 76%]
tests/unit/test_database.py ....                                         [ 82%]
tests/unit/test_event_model.py ....                                      [ 88%]
tests/unit/test_security.py ...                                          [ 92%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
__________________ test_invalid_event_returns_422[empty-name] __________________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
__________________ test_invalid_event_returns_422[blank-name] __________________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
_________________ test_invalid_event_returns_422[empty-venue] __________________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
__________________ test_invalid_event_returns_422[blank-code] __________________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
_______________ test_invalid_event_returns_422[unknown-category] _______________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
________________ test_invalid_event_returns_422[negative-price] ________________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: CHECK constraint failed: price_not_negative

The above exception was the direct cause of the following exception:
tests/api/test_event_create.py:116: in test_invalid_event_returns_422
    response = client.post(EVENTS_URL, json=event_payload(**overrides), headers=admin_headers)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/events/router.py:21: in create_event
    return service.create_event(db, data)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/events/service.py:19: in create_event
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
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) CHECK constraint failed: price_not_negative
E   [SQL: INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)]
E   [parameters: ('ROCK24', 'Rock Night', 'City Arena', 'concert', '2027-01-11 11:02:49.000000', -1.0, 100, '2026-12-12 11:02:49.606623')]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
____________ test_invalid_event_returns_422[price-with-3-decimals] _____________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
________________ test_invalid_event_returns_422[negative-seats] ________________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: CHECK constraint failed: seats_not_negative

The above exception was the direct cause of the following exception:
tests/api/test_event_create.py:116: in test_invalid_event_returns_422
    response = client.post(EVENTS_URL, json=event_payload(**overrides), headers=admin_headers)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/events/router.py:21: in create_event
    return service.create_event(db, data)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/events/service.py:19: in create_event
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
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) CHECK constraint failed: seats_not_negative
E   [SQL: INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)]
E   [parameters: ('ROCK24', 'Rock Night', 'City Arena', 'concert', '2027-01-11 11:02:50.000000', 199.99, -1, '2026-12-12 11:02:50.275634')]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
____________ test_invalid_event_returns_422[start-without-timezone] ____________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1837: in _execute_context
    context = constructor(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1750: in _init_compiled
    flattened_processors[key](compiled_params[key])
.venv/lib/python3.13/site-packages/sqlalchemy/sql/type_api.py:2213: in process
    fixed_process_param(value, dialect)
app/core/time.py:30: in process_bind_param
    raise ValueError("datetime must include a timezone")
E   ValueError: datetime must include a timezone

The above exception was the direct cause of the following exception:
tests/api/test_event_create.py:116: in test_invalid_event_returns_422
    response = client.post(EVENTS_URL, json=event_payload(**overrides), headers=admin_headers)
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/events/router.py:21: in create_event
    return service.create_event(db, data)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/events/service.py:19: in create_event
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
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1843: in _execute_context
    self._handle_dbapi_exception(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:2351: in _handle_dbapi_exception
    raise sqlalchemy_exception.with_traceback(exc_info[2]) from e
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1837: in _execute_context
    context = constructor(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1750: in _init_compiled
    flattened_processors[key](compiled_params[key])
.venv/lib/python3.13/site-packages/sqlalchemy/sql/type_api.py:2213: in process
    fixed_process_param(value, dialect)
app/core/time.py:30: in process_bind_param
    raise ValueError("datetime must include a timezone")
E   sqlalchemy.exc.StatementError: (builtins.ValueError) datetime must include a timezone
E   [SQL: INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)]
E   [parameters: [{'seats_available': 100, 'venue': 'City Arena', 'ticket_price': Decimal('199.99'), 'event_code': 'ROCK24', 'category': 'concert', 'name': 'Rock Night', 'starts_at': datetime.datetime(2030, 1, 10, 19, 30)}]]
______________ test_invalid_event_returns_422[start-in-the-past] _______________
tests/api/test_event_create.py:118: in test_invalid_event_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[empty-name]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[blank-name]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[empty-venue]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[blank-code]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[unknown-category]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[negative-price]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[price-with-3-decimals]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[negative-seats]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[start-without-timezone]
FAILED tests/api/test_event_create.py::test_invalid_event_returns_422[start-in-the-past]
======================== 10 failed, 59 passed in 8.94s =========================
```

**Commit** [`9cf01ce`](https://github.com/Rajat6110/event-booking-tdd-system/commit/9cf01ce): `test: invalid event data returns 422 (red)`

Note: `decimal-seats` already passed in the red run, because Pydantic refuses to turn `2.5` into a whole number. The other 10 cases failed: several reached the database and crashed there (`CHECK constraint failed`, which would be a 500 error), and the rest were wrongly accepted.

### Green
All the rules live in the request schema, so bad input is rejected before any business code runs.

```diff
diff --git a/backend/app/events/schemas.py b/backend/app/events/schemas.py
index 7bb32aa..a35812b 100644
--- a/backend/app/events/schemas.py
+++ b/backend/app/events/schemas.py
@@ -2,22 +2,38 @@
 
 from datetime import datetime
 from decimal import Decimal
-from typing import Annotated
+from typing import Annotated, Literal
 
-from pydantic import AfterValidator, BaseModel, ConfigDict
+from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator
+
+from app.core.time import utc_now
 
 # "rock24 " and "ROCK24" are the same event code.
-EventCode = Annotated[str, AfterValidator(lambda code: code.strip().upper())]
+EventCode = Annotated[
+    str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=20)
+]
+Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
+Category = Literal["concert", "conference", "sports", "theatre"]
+# Money: never negative, at most 2 decimal places (the column keeps exactly 2).
+Price = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
+SeatCount = Annotated[int, Field(ge=0)]
 
 
 class EventCreate(BaseModel):
     event_code: EventCode
-    name: str
-    venue: str
-    category: str
-    starts_at: datetime
-    ticket_price: Decimal
-    seats_available: int
+    name: Text
+    venue: Text
+    category: Category
+    starts_at: AwareDatetime  # must include a time zone offset, e.g. +05:30 or Z
+    ticket_price: Price
+    seats_available: SeatCount
+
+    @field_validator("starts_at")
+    @classmethod
+    def must_be_in_the_future(cls, value: datetime) -> datetime:
+        if value <= utc_now():
+            raise ValueError("Event must start in the future")
+        return value
 
 
 class EventOut(BaseModel):
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 69 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 14%]
tests/api/test_event_create.py .....................                     [ 44%]
tests/api/test_health.py .                                               [ 46%]
tests/api/test_login.py ...                                              [ 50%]
tests/api/test_register.py ...........                                   [ 66%]
tests/unit/test_config.py ...                                            [ 71%]
tests/unit/test_create_admin.py ..                                       [ 73%]
tests/unit/test_create_admin_script.py ..                                [ 76%]
tests/unit/test_database.py ....                                         [ 82%]
tests/unit/test_event_model.py ....                                      [ 88%]
tests/unit/test_security.py ...                                          [ 92%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 69 passed in 7.33s ==============================
```

**Commit** [`3c1f24c`](https://github.com/Rajat6110/event-booking-tdd-system/commit/3c1f24c): `feat: validate event fields (green)`

## Step 6: list upcoming events

### Red
A new `make_event` fixture inserts events straight into the database, because the API (rightly) refuses to create past events. An event that has already started is not "upcoming".

Added to `backend/tests/conftest.py`:
```python
def make_event(db_session):
    """Puts an event straight into the test database, skipping the API.

    Useful for set-ups the API forbids on purpose, such as events in the past.
    `starts_in` is a timedelta from now (negative means it already started).
    """
    from datetime import timedelta
    from decimal import Decimal

    from app.core.time import utc_now
    from app.events.models import Event

    counter = {"n": 0}

    def _make_event(starts_in=timedelta(days=30), **overrides):
        counter["n"] += 1
        data = {
            "event_code": f"EVT{counter['n']}",
            "name": f"Event {counter['n']}",
            "venue": "City Arena",
            "category": "concert",
            "starts_at": utc_now() + starts_in,
            "ticket_price": Decimal("100.00"),
            "seats_available": 50,
        }
        data.update(overrides)
        event = Event(**data)
        db_session.add(event)
        db_session.commit()
        db_session.refresh(event)
        return event

    return _make_event
```

`backend/tests/api/test_event_list.py`
```python
"""GET /api/events lists upcoming events, soonest first, for logged-in users."""

from datetime import timedelta

EVENTS_URL = "/api/events"


def test_lists_only_upcoming_events_soonest_first(client, register_and_login, make_event):
    later = make_event(starts_in=timedelta(days=10), name="Later")
    sooner = make_event(starts_in=timedelta(days=2), name="Sooner")
    make_event(starts_in=timedelta(days=-1), name="Yesterday")
    make_event(starts_in=timedelta(minutes=-1), name="Just started")

    response = client.get(EVENTS_URL, headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert [event["id"] for event in response.json()] == [sooner.id, later.id]


def test_empty_list_when_there_are_no_events(client, register_and_login):
    response = client.get(EVENTS_URL, headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert response.json() == []


def test_listing_events_requires_login(client):
    response = client.get(EVENTS_URL)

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
collected 72 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 13%]
tests/api/test_event_create.py .....................                     [ 43%]
tests/api/test_event_list.py FFF                                         [ 47%]
tests/api/test_health.py .                                               [ 48%]
tests/api/test_login.py ...                                              [ 52%]
tests/api/test_register.py ...........                                   [ 68%]
tests/unit/test_config.py ...                                            [ 72%]
tests/unit/test_create_admin.py ..                                       [ 75%]
tests/unit/test_create_admin_script.py ..                                [ 77%]
tests/unit/test_database.py ....                                         [ 83%]
tests/unit/test_event_model.py ....                                      [ 88%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
________________ test_lists_only_upcoming_events_soonest_first _________________
tests/api/test_event_list.py:16: in test_lists_only_upcoming_events_soonest_first
    assert response.status_code == 200
E   assert 405 == 200
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
___________________ test_empty_list_when_there_are_no_events ___________________
tests/api/test_event_list.py:23: in test_empty_list_when_there_are_no_events
    assert response.status_code == 200
E   assert 405 == 200
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
______________________ test_listing_events_requires_login ______________________
tests/api/test_event_list.py:30: in test_listing_events_requires_login
    assert response.status_code == 401
E   assert 405 == 401
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_list.py::test_lists_only_upcoming_events_soonest_first
FAILED tests/api/test_event_list.py::test_empty_list_when_there_are_no_events
FAILED tests/api/test_event_list.py::test_listing_events_requires_login - ass...
========================= 3 failed, 69 passed in 7.48s =========================
```

**Commit** [`b241eba`](https://github.com/Rajat6110/event-booking-tdd-system/commit/b241eba): `test: list upcoming events soonest first, login required (red)`

### Green

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index 6e75fe8..2d6c830 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -5,7 +5,7 @@ from sqlalchemy.orm import Session
 
 from app.auth.models import User
 from app.core.database import get_db
-from app.core.dependencies import require_admin
+from app.core.dependencies import get_current_user, require_admin
 from app.events import service
 from app.events.schemas import EventCreate, EventOut
 
@@ -19,3 +19,8 @@ def create_event(
     _admin: User = Depends(require_admin),
 ):
     return service.create_event(db, data)
+
+
+@router.get("", response_model=list[EventOut])
+def list_events(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
+    return service.list_upcoming_events(db)
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index a2d1875..c412b53 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -4,6 +4,7 @@ from sqlalchemy import select
 from sqlalchemy.orm import Session
 
 from app.core.errors import ConflictError
+from app.core.time import utc_now
 from app.events.models import Event
 from app.events.schemas import EventCreate
 
@@ -19,3 +20,9 @@ def create_event(db: Session, data: EventCreate) -> Event:
     db.commit()
     db.refresh(event)
     return event
+
+
+def list_upcoming_events(db: Session) -> list[Event]:
+    """Events that have not started yet, soonest first."""
+    query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
+    return list(db.scalars(query))
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 72 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 13%]
tests/api/test_event_create.py .....................                     [ 43%]
tests/api/test_event_list.py ...                                         [ 47%]
tests/api/test_health.py .                                               [ 48%]
tests/api/test_login.py ...                                              [ 52%]
tests/api/test_register.py ...........                                   [ 68%]
tests/unit/test_config.py ...                                            [ 72%]
tests/unit/test_create_admin.py ..                                       [ 75%]
tests/unit/test_create_admin_script.py ..                                [ 77%]
tests/unit/test_database.py ....                                         [ 83%]
tests/unit/test_event_model.py ....                                      [ 88%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 72 passed in 7.32s ==============================
```

**Commit** [`2e05b34`](https://github.com/Rajat6110/event-booking-tdd-system/commit/2e05b34): `feat: list upcoming events (green)`

## Step 7: event detail (decision 6)

### Red

`backend/tests/api/test_event_detail.py`
```python
"""GET /api/events/{id} returns one event (decision 6: a helper for the frontend)."""


def test_returns_the_event(client, register_and_login, make_event):
    event = make_event(name="Rock Night")

    response = client.get(f"/api/events/{event.id}", headers=register_and_login()["headers"])

    assert response.status_code == 200
    assert response.json()["name"] == "Rock Night"


def test_missing_event_returns_404(client, register_and_login):
    response = client.get("/api/events/999", headers=register_and_login()["headers"])

    assert response.status_code == 404
    assert response.json() == {"detail": "Event not found"}


def test_event_detail_requires_login(client, make_event):
    event = make_event()

    response = client.get(f"/api/events/{event.id}")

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
collected 75 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 13%]
tests/api/test_event_create.py .....................                     [ 41%]
tests/api/test_event_detail.py FFF                                       [ 45%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_health.py .                                               [ 50%]
tests/api/test_login.py ...                                              [ 54%]
tests/api/test_register.py ...........                                   [ 69%]
tests/unit/test_config.py ...                                            [ 73%]
tests/unit/test_create_admin.py ..                                       [ 76%]
tests/unit/test_create_admin_script.py ..                                [ 78%]
tests/unit/test_database.py ....                                         [ 84%]
tests/unit/test_event_model.py ....                                      [ 89%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________________________ test_returns_the_event ____________________________
tests/api/test_event_detail.py:9: in test_returns_the_event
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
________________________ test_missing_event_returns_404 ________________________
tests/api/test_event_detail.py:17: in test_missing_event_returns_404
    assert response.json() == {"detail": "Event not found"}
E   AssertionError: assert {'detail': 'Not Found'} == {'detail': 'Event not found'}
E     
E     Differing items:
E     {'detail': 'Not Found'} != {'detail': 'Event not found'}
E     Use -v to get more diff
_______________________ test_event_detail_requires_login _______________________
tests/api/test_event_detail.py:25: in test_event_detail_requires_login
    assert response.status_code == 401
E   assert 404 == 401
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_detail.py::test_returns_the_event - assert 404 ==...
FAILED tests/api/test_event_detail.py::test_missing_event_returns_404 - Asser...
FAILED tests/api/test_event_detail.py::test_event_detail_requires_login - ass...
========================= 3 failed, 72 passed in 8.13s =========================
```

**Commit** [`e2eee19`](https://github.com/Rajat6110/event-booking-tdd-system/commit/e2eee19): `test: event detail returns the event or 404 (red)`

### Green

```diff
diff --git a/backend/app/core/errors.py b/backend/app/core/errors.py
index 4fc64de..e363771 100644
--- a/backend/app/core/errors.py
+++ b/backend/app/core/errors.py
@@ -28,3 +28,9 @@ class ForbiddenError(AppError):
     """The caller is logged in but not allowed to do this."""
 
     status_code = 403
+
+
+class NotFoundError(AppError):
+    """The requested item does not exist."""
+
+    status_code = 404
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index 2d6c830..4f5ac42 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -24,3 +24,8 @@ def create_event(
 @router.get("", response_model=list[EventOut])
 def list_events(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
     return service.list_upcoming_events(db)
+
+
+@router.get("/{event_id}", response_model=EventOut)
+def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
+    return service.get_event(db, event_id)
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index c412b53..2c50a03 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -3,7 +3,7 @@
 from sqlalchemy import select
 from sqlalchemy.orm import Session
 
-from app.core.errors import ConflictError
+from app.core.errors import ConflictError, NotFoundError
 from app.core.time import utc_now
 from app.events.models import Event
 from app.events.schemas import EventCreate
@@ -26,3 +26,10 @@ def list_upcoming_events(db: Session) -> list[Event]:
     """Events that have not started yet, soonest first."""
     query = select(Event).where(Event.starts_at > utc_now()).order_by(Event.starts_at)
     return list(db.scalars(query))
+
+
+def get_event(db: Session, event_id: int) -> Event:
+    event = db.get(Event, event_id)
+    if event is None:
+        raise NotFoundError("Event not found")
+    return event
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 75 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 13%]
tests/api/test_event_create.py .....................                     [ 41%]
tests/api/test_event_detail.py ...                                       [ 45%]
tests/api/test_event_list.py ...                                         [ 49%]
tests/api/test_health.py .                                               [ 50%]
tests/api/test_login.py ...                                              [ 54%]
tests/api/test_register.py ...........                                   [ 69%]
tests/unit/test_config.py ...                                            [ 73%]
tests/unit/test_create_admin.py ..                                       [ 76%]
tests/unit/test_create_admin_script.py ..                                [ 78%]
tests/unit/test_database.py ....                                         [ 84%]
tests/unit/test_event_model.py ....                                      [ 89%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 75 passed in 8.52s ==============================
```

**Commit** [`40d773b`](https://github.com/Rajat6110/event-booking-tdd-system/commit/40d773b): `feat: add event detail endpoint (green)`

## Step 8: update an event

`PUT` replaces the whole event, so it takes the same fields and the same rules as create.

### 8a Red: an admin changes every field

`backend/tests/api/test_event_update.py`
```python
"""PUT /api/events/{id} lets an admin change an event."""

from datetime import timedelta

from app.core.time import utc_now


def update_payload(**overrides):
    data = {
        "event_code": "JAZZ25",
        "name": "Jazz Evening",
        "venue": "Blue Hall",
        "category": "theatre",
        "starts_at": (utc_now() + timedelta(days=60)).replace(microsecond=0).isoformat(),
        "ticket_price": "350.50",
        "seats_available": 80,
    }
    data.update(overrides)
    return data


def test_admin_updates_every_field(client, admin_headers, make_event):
    event = make_event()

    response = client.put(f"/api/events/{event.id}", json=update_payload(), headers=admin_headers)

    assert response.status_code == 200
    stored = client.get(f"/api/events/{event.id}", headers=admin_headers).json()
    assert stored["event_code"] == "JAZZ25"
    assert stored["name"] == "Jazz Evening"
    assert stored["venue"] == "Blue Hall"
    assert stored["category"] == "theatre"
    assert stored["ticket_price"] == "350.50"
    assert stored["seats_available"] == 80


def test_update_uses_the_same_validation_as_create(client, admin_headers, make_event):
    event = make_event()

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(ticket_price="-5"), headers=admin_headers
    )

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
collected 77 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_detail.py ...                                       [ 44%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_update.py FF                                        [ 50%]
tests/api/test_health.py .                                               [ 51%]
tests/api/test_login.py ...                                              [ 55%]
tests/api/test_register.py ...........                                   [ 70%]
tests/unit/test_config.py ...                                            [ 74%]
tests/unit/test_create_admin.py ..                                       [ 76%]
tests/unit/test_create_admin_script.py ..                                [ 79%]
tests/unit/test_database.py ....                                         [ 84%]
tests/unit/test_event_model.py ....                                      [ 89%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
________________________ test_admin_updates_every_field ________________________
tests/api/test_event_update.py:27: in test_admin_updates_every_field
    assert response.status_code == 200
E   assert 405 == 200
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
________________ test_update_uses_the_same_validation_as_create ________________
tests/api/test_event_update.py:44: in test_update_uses_the_same_validation_as_create
    assert response.status_code == 422
E   assert 405 == 422
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_update.py::test_admin_updates_every_field - asser...
FAILED tests/api/test_event_update.py::test_update_uses_the_same_validation_as_create
========================= 2 failed, 75 passed in 8.62s =========================
```

**Commit** [`4bae148`](https://github.com/Rajat6110/event-booking-tdd-system/commit/4bae148): `test: admin updates an event (red)`

### 8a Green
On purpose, not admin-only and no duplicate-code check yet; the next two red tests demand those.

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index 4f5ac42..16fc8fd 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -29,3 +29,8 @@ def list_events(db: Session = Depends(get_db), _user: User = Depends(get_current
 @router.get("/{event_id}", response_model=EventOut)
 def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
     return service.get_event(db, event_id)
+
+
+@router.put("/{event_id}", response_model=EventOut)
+def update_event(event_id: int, data: EventCreate, db: Session = Depends(get_db)):
+    return service.update_event(db, event_id, data)
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index 2c50a03..04f1541 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -33,3 +33,12 @@ def get_event(db: Session, event_id: int) -> Event:
     if event is None:
         raise NotFoundError("Event not found")
     return event
+
+
+def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
+    event = get_event(db, event_id)
+    for field, value in data.model_dump().items():
+        setattr(event, field, value)
+    db.commit()
+    db.refresh(event)
+    return event
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 77 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 40%]
tests/api/test_event_detail.py ...                                       [ 44%]
tests/api/test_event_list.py ...                                         [ 48%]
tests/api/test_event_update.py ..                                        [ 50%]
tests/api/test_health.py .                                               [ 51%]
tests/api/test_login.py ...                                              [ 55%]
tests/api/test_register.py ...........                                   [ 70%]
tests/unit/test_config.py ...                                            [ 74%]
tests/unit/test_create_admin.py ..                                       [ 76%]
tests/unit/test_create_admin_script.py ..                                [ 79%]
tests/unit/test_database.py ....                                         [ 84%]
tests/unit/test_event_model.py ....                                      [ 89%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 77 passed in 9.13s ==============================
```

**Commit** [`eea2db5`](https://github.com/Rajat6110/event-booking-tdd-system/commit/eea2db5): `feat: update events (green)`

### 8b Red: admin only, and 404 for a missing event

```python
def test_normal_user_cannot_update_events(client, register_and_login, make_event):
    event = make_event()

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(), headers=register_and_login()["headers"]
    )

    assert response.status_code == 403


def test_updating_requires_login(client, make_event):
    event = make_event()

    response = client.put(f"/api/events/{event.id}", json=update_payload())

    assert response.status_code == 401


def test_updating_a_missing_event_returns_404(client, admin_headers):
    response = client.put("/api/events/999", json=update_payload(), headers=admin_headers)

    assert response.status_code == 404
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 80 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 38%]
tests/api/test_event_detail.py ...                                       [ 42%]
tests/api/test_event_list.py ...                                         [ 46%]
tests/api/test_event_update.py ..FF.                                     [ 52%]
tests/api/test_health.py .                                               [ 53%]
tests/api/test_login.py ...                                              [ 57%]
tests/api/test_register.py ...........                                   [ 71%]
tests/unit/test_config.py ...                                            [ 75%]
tests/unit/test_create_admin.py ..                                       [ 77%]
tests/unit/test_create_admin_script.py ..                                [ 80%]
tests/unit/test_database.py ....                                         [ 85%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________________ test_normal_user_cannot_update_events _____________________
tests/api/test_event_update.py:54: in test_normal_user_cannot_update_events
    assert response.status_code == 403
E   assert 200 == 403
E    +  where 200 = <Response [200 OK]>.status_code
_________________________ test_updating_requires_login _________________________
tests/api/test_event_update.py:62: in test_updating_requires_login
    assert response.status_code == 401
E   assert 200 == 401
E    +  where 200 = <Response [200 OK]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_update.py::test_normal_user_cannot_update_events
FAILED tests/api/test_event_update.py::test_updating_requires_login - assert ...
========================= 2 failed, 78 passed in 9.21s =========================
```

**Commit** [`c453b82`](https://github.com/Rajat6110/event-booking-tdd-system/commit/c453b82): `test: only admins can update events; missing event is 404 (red)`

Note: the 404 test already passed in the red run, because `update_event` reuses `get_event`, which raises `NotFoundError`. The two real failures were the missing admin check.

### 8b Green

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index 16fc8fd..a3b2b3e 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -32,5 +32,10 @@ def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depend
 
 
 @router.put("/{event_id}", response_model=EventOut)
-def update_event(event_id: int, data: EventCreate, db: Session = Depends(get_db)):
+def update_event(
+    event_id: int,
+    data: EventCreate,
+    db: Session = Depends(get_db),
+    _admin: User = Depends(require_admin),
+):
     return service.update_event(db, event_id, data)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 80 items

tests/api/test_admin_guard.py ....                                       [  5%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 38%]
tests/api/test_event_detail.py ...                                       [ 42%]
tests/api/test_event_list.py ...                                         [ 46%]
tests/api/test_event_update.py .....                                     [ 52%]
tests/api/test_health.py .                                               [ 53%]
tests/api/test_login.py ...                                              [ 57%]
tests/api/test_register.py ...........                                   [ 71%]
tests/unit/test_config.py ...                                            [ 75%]
tests/unit/test_create_admin.py ..                                       [ 77%]
tests/unit/test_create_admin_script.py ..                                [ 80%]
tests/unit/test_database.py ....                                         [ 85%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 80 passed in 9.12s ==============================
```

**Commit** [`5ac319b`](https://github.com/Rajat6110/event-booking-tdd-system/commit/5ac319b): `feat: restrict event updates to admins (green)`

### 8c Red: duplicate code on update
The PDF says a duplicate code must be rejected on update too. An event keeping its own code (in any spelling) is not a duplicate.

```python
def test_changing_to_another_events_code_returns_409(client, admin_headers, make_event):
    make_event(event_code="TAKEN1")
    event = make_event(event_code="MINE01")

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(event_code="taken1 "), headers=admin_headers
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "Event code already exists"}


def test_keeping_its_own_code_is_allowed(client, admin_headers, make_event):
    event = make_event(event_code="MINE01")

    response = client.put(
        f"/api/events/{event.id}", json=update_payload(event_code="mine01"), headers=admin_headers
    )

    assert response.status_code == 200
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 82 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 37%]
tests/api/test_event_detail.py ...                                       [ 41%]
tests/api/test_event_list.py ...                                         [ 45%]
tests/api/test_event_update.py .....F.                                   [ 53%]
tests/api/test_health.py .                                               [ 54%]
tests/api/test_login.py ...                                              [ 58%]
tests/api/test_register.py ...........                                   [ 71%]
tests/unit/test_config.py ...                                            [ 75%]
tests/unit/test_create_admin.py ..                                       [ 78%]
tests/unit/test_create_admin_script.py ..                                [ 80%]
tests/unit/test_database.py ....                                         [ 85%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_______________ test_changing_to_another_events_code_returns_409 _______________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: UNIQUE constraint failed: events.event_code

The above exception was the direct cause of the following exception:
tests/api/test_event_update.py:75: in test_changing_to_another_events_code_returns_409
    response = client.put(
.venv/lib/python3.13/site-packages/httpx2/_client.py:1241: in put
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
app/events/router.py:41: in update_event
    return service.update_event(db, event_id, data)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/events/service.py:42: in update_event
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
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) UNIQUE constraint failed: events.event_code
E   [SQL: UPDATE events SET event_code=?, name=?, venue=?, category=?, starts_at=?, ticket_price=?, seats_available=? WHERE events.id = ?]
E   [parameters: ('TAKEN1', 'Jazz Evening', 'Blue Hall', 'theatre', '2027-02-10 11:05:57.000000', 350.5, 80, 2)]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
=========================== short test summary info ============================
FAILED tests/api/test_event_update.py::test_changing_to_another_events_code_returns_409
========================= 1 failed, 81 passed in 9.88s =========================
```

**Commit** [`e372458`](https://github.com/Rajat6110/event-booking-tdd-system/commit/e372458): `test: duplicate event code on update returns 409 (red)`

Note: `test_keeping_its_own_code_is_allowed` already passed in the red run, since there was no duplicate check on update at all yet. It is there to make sure the new check does not block an event from keeping its own code.

### 8c Green

```diff
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index 04f1541..3f00462 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -37,6 +37,9 @@ def get_event(db: Session, event_id: int) -> Event:
 
 def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
     event = get_event(db, event_id)
+    clash = select(Event).where(Event.event_code == data.event_code, Event.id != event_id)
+    if db.scalar(clash) is not None:
+        raise ConflictError(CODE_TAKEN)
     for field, value in data.model_dump().items():
         setattr(event, field, value)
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
collected 82 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 37%]
tests/api/test_event_detail.py ...                                       [ 41%]
tests/api/test_event_list.py ...                                         [ 45%]
tests/api/test_event_update.py .......                                   [ 53%]
tests/api/test_health.py .                                               [ 54%]
tests/api/test_login.py ...                                              [ 58%]
tests/api/test_register.py ...........                                   [ 71%]
tests/unit/test_config.py ...                                            [ 75%]
tests/unit/test_create_admin.py ..                                       [ 78%]
tests/unit/test_create_admin_script.py ..                                [ 80%]
tests/unit/test_database.py ....                                         [ 85%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 82 passed in 10.14s ==============================
```

**Commit** [`b6974cc`](https://github.com/Rajat6110/event-booking-tdd-system/commit/b6974cc): `feat: reject duplicate event codes on update (green)`

### 8c Refactor: one duplicate-code check
Create and update each had their own copy of the duplicate check. Both now call `_ensure_code_is_free`.

```diff
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index 3f00462..d0abe2f 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -11,10 +11,18 @@ from app.events.schemas import EventCreate
 CODE_TAKEN = "Event code already exists"
 
 
-def create_event(db: Session, data: EventCreate) -> Event:
-    if db.scalar(select(Event).where(Event.event_code == data.event_code)) is not None:
+def _ensure_code_is_free(db: Session, event_code: str, ignore_event_id: int | None = None) -> None:
+    """Raise ConflictError if another event already uses this code."""
+    query = select(Event).where(Event.event_code == event_code)
+    if ignore_event_id is not None:
+        query = query.where(Event.id != ignore_event_id)
+    if db.scalar(query) is not None:
         raise ConflictError(CODE_TAKEN)
 
+
+def create_event(db: Session, data: EventCreate) -> Event:
+    _ensure_code_is_free(db, data.event_code)
+
     event = Event(**data.model_dump())
     db.add(event)
     db.commit()
@@ -37,9 +45,7 @@ def get_event(db: Session, event_id: int) -> Event:
 
 def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
     event = get_event(db, event_id)
-    clash = select(Event).where(Event.event_code == data.event_code, Event.id != event_id)
-    if db.scalar(clash) is not None:
-        raise ConflictError(CODE_TAKEN)
+    _ensure_code_is_free(db, data.event_code, ignore_event_id=event_id)
     for field, value in data.model_dump().items():
         setattr(event, field, value)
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
collected 82 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 12%]
tests/api/test_event_create.py .....................                     [ 37%]
tests/api/test_event_detail.py ...                                       [ 41%]
tests/api/test_event_list.py ...                                         [ 45%]
tests/api/test_event_update.py .......                                   [ 53%]
tests/api/test_health.py .                                               [ 54%]
tests/api/test_login.py ...                                              [ 58%]
tests/api/test_register.py ...........                                   [ 71%]
tests/unit/test_config.py ...                                            [ 75%]
tests/unit/test_create_admin.py ..                                       [ 78%]
tests/unit/test_create_admin_script.py ..                                [ 80%]
tests/unit/test_database.py ....                                         [ 85%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 93%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 82 passed in 9.70s ==============================
```

**Commit** [`340ceee`](https://github.com/Rajat6110/event-booking-tdd-system/commit/340ceee): `refactor: share the event code uniqueness check`

## Step 9: delete an event

### Red
Decision 3 (block deleting an event with confirmed bookings) can only be tested once bookings exist, so it moves to Phase 4.

`backend/tests/api/test_event_delete.py`
```python
"""DELETE /api/events/{id} lets an admin remove an event.

The rule "blocked with 409 while confirmed bookings exist" (decision 3) is
tested in Phase 4, once bookings exist.
"""


def test_admin_deletes_an_event_and_it_is_gone(client, admin_headers, make_event):
    event = make_event()

    response = client.delete(f"/api/events/{event.id}", headers=admin_headers)

    assert response.status_code == 204
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).status_code == 404


def test_deleting_a_missing_event_returns_404(client, admin_headers):
    response = client.delete("/api/events/999", headers=admin_headers)

    assert response.status_code == 404


def test_normal_user_cannot_delete_events(client, register_and_login, make_event):
    event = make_event()

    response = client.delete(f"/api/events/{event.id}", headers=register_and_login()["headers"])

    assert response.status_code == 403


def test_deleting_requires_login(client, make_event):
    event = make_event()

    response = client.delete(f"/api/events/{event.id}")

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
collected 86 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 11%]
tests/api/test_event_create.py .....................                     [ 36%]
tests/api/test_event_delete.py FFFF                                      [ 40%]
tests/api/test_event_detail.py ...                                       [ 44%]
tests/api/test_event_list.py ...                                         [ 47%]
tests/api/test_event_update.py .......                                   [ 55%]
tests/api/test_health.py .                                               [ 56%]
tests/api/test_login.py ...                                              [ 60%]
tests/api/test_register.py ...........                                   [ 73%]
tests/unit/test_config.py ...                                            [ 76%]
tests/unit/test_create_admin.py ..                                       [ 79%]
tests/unit/test_create_admin_script.py ..                                [ 81%]
tests/unit/test_database.py ....                                         [ 86%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 94%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
__________________ test_admin_deletes_an_event_and_it_is_gone __________________
tests/api/test_event_delete.py:13: in test_admin_deletes_an_event_and_it_is_gone
    assert response.status_code == 204
E   assert 405 == 204
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
__________________ test_deleting_a_missing_event_returns_404 ___________________
tests/api/test_event_delete.py:20: in test_deleting_a_missing_event_returns_404
    assert response.status_code == 404
E   assert 405 == 404
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
____________________ test_normal_user_cannot_delete_events _____________________
tests/api/test_event_delete.py:28: in test_normal_user_cannot_delete_events
    assert response.status_code == 403
E   assert 405 == 403
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
_________________________ test_deleting_requires_login _________________________
tests/api/test_event_delete.py:36: in test_deleting_requires_login
    assert response.status_code == 401
E   assert 405 == 401
E    +  where 405 = <Response [405 Method Not Allowed]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_delete.py::test_admin_deletes_an_event_and_it_is_gone
FAILED tests/api/test_event_delete.py::test_deleting_a_missing_event_returns_404
FAILED tests/api/test_event_delete.py::test_normal_user_cannot_delete_events
FAILED tests/api/test_event_delete.py::test_deleting_requires_login - assert ...
========================= 4 failed, 82 passed in 9.61s =========================
```

**Commit** [`9c49663`](https://github.com/Rajat6110/event-booking-tdd-system/commit/9c49663): `test: admin deletes an event (red)`

### Green

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index a3b2b3e..ee3feba 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -39,3 +39,12 @@ def update_event(
     _admin: User = Depends(require_admin),
 ):
     return service.update_event(db, event_id, data)
+
+
+@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
+def delete_event(
+    event_id: int,
+    db: Session = Depends(get_db),
+    _admin: User = Depends(require_admin),
+):
+    service.delete_event(db, event_id)
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index d0abe2f..b122c4c 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -51,3 +51,8 @@ def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
     db.commit()
     db.refresh(event)
     return event
+
+
+def delete_event(db: Session, event_id: int) -> None:
+    db.delete(get_event(db, event_id))
+    db.commit()
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 86 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 11%]
tests/api/test_event_create.py .....................                     [ 36%]
tests/api/test_event_delete.py ....                                      [ 40%]
tests/api/test_event_detail.py ...                                       [ 44%]
tests/api/test_event_list.py ...                                         [ 47%]
tests/api/test_event_update.py .......                                   [ 55%]
tests/api/test_health.py .                                               [ 56%]
tests/api/test_login.py ...                                              [ 60%]
tests/api/test_register.py ...........                                   [ 73%]
tests/unit/test_config.py ...                                            [ 76%]
tests/unit/test_create_admin.py ..                                       [ 79%]
tests/unit/test_create_admin_script.py ..                                [ 81%]
tests/unit/test_database.py ....                                         [ 86%]
tests/unit/test_event_model.py ....                                      [ 90%]
tests/unit/test_security.py ...                                          [ 94%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 86 passed in 9.86s ==============================
```

**Commit** [`7ee1810`](https://github.com/Rajat6110/event-booking-tdd-system/commit/7ee1810): `feat: delete events (green)`

## Step 10: add seats

### Red
The seat count must be a real whole number of at least 1. I added the string `"50"`, `true` and `null` beyond the roadmap's list, because Pydantic would quietly turn `"50"` and `true` into numbers unless told to be strict. Every rejected request must leave the seats unchanged.

`backend/tests/api/test_event_add_seats.py`
```python
"""POST /api/events/{id}/add-seats with {"seats": 50} lets an admin add capacity."""

import pytest


def test_admin_adds_seats(client, admin_headers, make_event):
    event = make_event(seats_available=10)

    response = client.post(f"/api/events/{event.id}/add-seats", json={"seats": 50}, headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["seats_available"] == 60


@pytest.mark.parametrize(
    "seats", [0, -5, 2.5, "50", True, None], ids=["zero", "negative", "decimal", "string", "bool", "null"]
)
def test_invalid_seat_count_returns_422_and_changes_nothing(client, admin_headers, make_event, seats):
    event = make_event(seats_available=10)

    response = client.post(
        f"/api/events/{event.id}/add-seats", json={"seats": seats}, headers=admin_headers
    )

    assert response.status_code == 422
    assert client.get(f"/api/events/{event.id}", headers=admin_headers).json()["seats_available"] == 10


def test_adding_seats_to_a_missing_event_returns_404(client, admin_headers):
    response = client.post("/api/events/999/add-seats", json={"seats": 5}, headers=admin_headers)

    assert response.status_code == 404


def test_normal_user_cannot_add_seats(client, register_and_login, make_event):
    event = make_event()

    response = client.post(
        f"/api/events/{event.id}/add-seats", json={"seats": 5}, headers=register_and_login()["headers"]
    )

    assert response.status_code == 403


def test_adding_seats_requires_login(client, make_event):
    event = make_event()

    response = client.post(f"/api/events/{event.id}/add-seats", json={"seats": 5})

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
collected 96 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 10%]
tests/api/test_event_add_seats.py FFFFFFF.FF                             [ 20%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py ....                                      [ 46%]
tests/api/test_event_detail.py ...                                       [ 50%]
tests/api/test_event_list.py ...                                         [ 53%]
tests/api/test_event_update.py .......                                   [ 60%]
tests/api/test_health.py .                                               [ 61%]
tests/api/test_login.py ...                                              [ 64%]
tests/api/test_register.py ...........                                   [ 76%]
tests/unit/test_config.py ...                                            [ 79%]
tests/unit/test_create_admin.py ..                                       [ 81%]
tests/unit/test_create_admin_script.py ..                                [ 83%]
tests/unit/test_database.py ....                                         [ 87%]
tests/unit/test_event_model.py ....                                      [ 91%]
tests/unit/test_security.py ...                                          [ 94%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________________________ test_admin_adds_seats _____________________________
tests/api/test_event_add_seats.py:11: in test_admin_adds_seats
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
________ test_invalid_seat_count_returns_422_and_changes_nothing[zero] _________
tests/api/test_event_add_seats.py:25: in test_invalid_seat_count_returns_422_and_changes_nothing
    assert response.status_code == 422
E   assert 404 == 422
E    +  where 404 = <Response [404 Not Found]>.status_code
______ test_invalid_seat_count_returns_422_and_changes_nothing[negative] _______
tests/api/test_event_add_seats.py:25: in test_invalid_seat_count_returns_422_and_changes_nothing
    assert response.status_code == 422
E   assert 404 == 422
E    +  where 404 = <Response [404 Not Found]>.status_code
_______ test_invalid_seat_count_returns_422_and_changes_nothing[decimal] _______
tests/api/test_event_add_seats.py:25: in test_invalid_seat_count_returns_422_and_changes_nothing
    assert response.status_code == 422
E   assert 404 == 422
E    +  where 404 = <Response [404 Not Found]>.status_code
_______ test_invalid_seat_count_returns_422_and_changes_nothing[string] ________
tests/api/test_event_add_seats.py:25: in test_invalid_seat_count_returns_422_and_changes_nothing
    assert response.status_code == 422
E   assert 404 == 422
E    +  where 404 = <Response [404 Not Found]>.status_code
________ test_invalid_seat_count_returns_422_and_changes_nothing[bool] _________
tests/api/test_event_add_seats.py:25: in test_invalid_seat_count_returns_422_and_changes_nothing
    assert response.status_code == 422
E   assert 404 == 422
E    +  where 404 = <Response [404 Not Found]>.status_code
________ test_invalid_seat_count_returns_422_and_changes_nothing[null] _________
tests/api/test_event_add_seats.py:25: in test_invalid_seat_count_returns_422_and_changes_nothing
    assert response.status_code == 422
E   assert 404 == 422
E    +  where 404 = <Response [404 Not Found]>.status_code
______________________ test_normal_user_cannot_add_seats _______________________
tests/api/test_event_add_seats.py:42: in test_normal_user_cannot_add_seats
    assert response.status_code == 403
E   assert 404 == 403
E    +  where 404 = <Response [404 Not Found]>.status_code
_______________________ test_adding_seats_requires_login _______________________
tests/api/test_event_add_seats.py:50: in test_adding_seats_requires_login
    assert response.status_code == 401
E   assert 404 == 401
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_event_add_seats.py::test_admin_adds_seats - assert 404 ...
FAILED tests/api/test_event_add_seats.py::test_invalid_seat_count_returns_422_and_changes_nothing[zero]
FAILED tests/api/test_event_add_seats.py::test_invalid_seat_count_returns_422_and_changes_nothing[negative]
FAILED tests/api/test_event_add_seats.py::test_invalid_seat_count_returns_422_and_changes_nothing[decimal]
FAILED tests/api/test_event_add_seats.py::test_invalid_seat_count_returns_422_and_changes_nothing[string]
FAILED tests/api/test_event_add_seats.py::test_invalid_seat_count_returns_422_and_changes_nothing[bool]
FAILED tests/api/test_event_add_seats.py::test_invalid_seat_count_returns_422_and_changes_nothing[null]
FAILED tests/api/test_event_add_seats.py::test_normal_user_cannot_add_seats
FAILED tests/api/test_event_add_seats.py::test_adding_seats_requires_login - ...
======================== 9 failed, 87 passed in 11.39s =========================
```

**Commit** [`7582738`](https://github.com/Rajat6110/event-booking-tdd-system/commit/7582738): `test: admin adds seats; invalid counts give 422 (red)`

Note: the 404 test passed in the red run, but only because the whole URL did not exist yet. After green it passes for the right reason (`get_event` raises `NotFoundError`).

### Green

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index ee3feba..5346704 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -7,7 +7,7 @@ from app.auth.models import User
 from app.core.database import get_db
 from app.core.dependencies import get_current_user, require_admin
 from app.events import service
-from app.events.schemas import EventCreate, EventOut
+from app.events.schemas import AddSeatsRequest, EventCreate, EventOut
 
 router = APIRouter(prefix="/api/events", tags=["events"])
 
@@ -48,3 +48,13 @@ def delete_event(
     _admin: User = Depends(require_admin),
 ):
     service.delete_event(db, event_id)
+
+
+@router.post("/{event_id}/add-seats", response_model=EventOut)
+def add_seats(
+    event_id: int,
+    data: AddSeatsRequest,
+    db: Session = Depends(get_db),
+    _admin: User = Depends(require_admin),
+):
+    return service.add_seats(db, event_id, data.seats)
diff --git a/backend/app/events/schemas.py b/backend/app/events/schemas.py
index a35812b..cc13f9d 100644
--- a/backend/app/events/schemas.py
+++ b/backend/app/events/schemas.py
@@ -4,7 +4,15 @@ from datetime import datetime
 from decimal import Decimal
 from typing import Annotated, Literal
 
-from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator
+from pydantic import (
+    AwareDatetime,
+    BaseModel,
+    ConfigDict,
+    Field,
+    StrictInt,
+    StringConstraints,
+    field_validator,
+)
 
 from app.core.time import utc_now
 
@@ -47,3 +55,8 @@ class EventOut(BaseModel):
     starts_at: datetime
     ticket_price: Decimal
     seats_available: int
+
+
+class AddSeatsRequest(BaseModel):
+    # Strict: "50", 2.5 and true are rejected instead of being quietly converted.
+    seats: Annotated[StrictInt, Field(gt=0)]
diff --git a/backend/app/events/service.py b/backend/app/events/service.py
index b122c4c..8cf296c 100644
--- a/backend/app/events/service.py
+++ b/backend/app/events/service.py
@@ -1,6 +1,6 @@
 """Business rules for events."""
 
-from sqlalchemy import select
+from sqlalchemy import select, update
 from sqlalchemy.orm import Session
 
 from app.core.errors import ConflictError, NotFoundError
@@ -56,3 +56,17 @@ def update_event(db: Session, event_id: int, data: EventCreate) -> Event:
 def delete_event(db: Session, event_id: int) -> None:
     db.delete(get_event(db, event_id))
     db.commit()
+
+
+def add_seats(db: Session, event_id: int, seats: int) -> Event:
+    event = get_event(db, event_id)
+    # One UPDATE that adds in the database, so two admins adding seats at the
+    # same moment cannot overwrite each other's change.
+    db.execute(
+        update(Event)
+        .where(Event.id == event_id)
+        .values(seats_available=Event.seats_available + seats)
+    )
+    db.commit()
+    db.refresh(event)
+    return event
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 96 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 10%]
tests/api/test_event_add_seats.py ..........                             [ 20%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py ....                                      [ 46%]
tests/api/test_event_detail.py ...                                       [ 50%]
tests/api/test_event_list.py ...                                         [ 53%]
tests/api/test_event_update.py .......                                   [ 60%]
tests/api/test_health.py .                                               [ 61%]
tests/api/test_login.py ...                                              [ 64%]
tests/api/test_register.py ...........                                   [ 76%]
tests/unit/test_config.py ...                                            [ 79%]
tests/unit/test_create_admin.py ..                                       [ 81%]
tests/unit/test_create_admin_script.py ..                                [ 83%]
tests/unit/test_database.py ....                                         [ 87%]
tests/unit/test_event_model.py ....                                      [ 91%]
tests/unit/test_security.py ...                                          [ 94%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 96 passed in 11.94s ==============================
```

**Commit** [`c262b8f`](https://github.com/Rajat6110/event-booking-tdd-system/commit/c262b8f): `feat: add seats to an event (green)`

## Refactor: route-level gatekeepers
Every event route took an unused `_admin` or `_user` parameter just to run the access check. The routes now list their gatekeeper in `dependencies=ADMIN_ONLY` or `dependencies=LOGGED_IN`, so the access rule is visible on the decorator line and the functions only take what they use.

```diff
diff --git a/backend/app/events/router.py b/backend/app/events/router.py
index 5346704..bdd0bda 100644
--- a/backend/app/events/router.py
+++ b/backend/app/events/router.py
@@ -3,7 +3,6 @@
 from fastapi import APIRouter, Depends, status
 from sqlalchemy.orm import Session
 
-from app.auth.models import User
 from app.core.database import get_db
 from app.core.dependencies import get_current_user, require_admin
 from app.events import service
@@ -11,50 +10,39 @@ from app.events.schemas import AddSeatsRequest, EventCreate, EventOut
 
 router = APIRouter(prefix="/api/events", tags=["events"])
 
+# Gatekeepers, run before the route. They only check access, so the route
+# itself does not need the user they return.
+LOGGED_IN = [Depends(get_current_user)]
+ADMIN_ONLY = [Depends(require_admin)]
 
-@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
-def create_event(
-    data: EventCreate,
-    db: Session = Depends(get_db),
-    _admin: User = Depends(require_admin),
-):
+
+@router.post(
+    "", response_model=EventOut, status_code=status.HTTP_201_CREATED, dependencies=ADMIN_ONLY
+)
+def create_event(data: EventCreate, db: Session = Depends(get_db)):
     return service.create_event(db, data)
 
 
-@router.get("", response_model=list[EventOut])
-def list_events(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
+@router.get("", response_model=list[EventOut], dependencies=LOGGED_IN)
+def list_events(db: Session = Depends(get_db)):
     return service.list_upcoming_events(db)
 
 
-@router.get("/{event_id}", response_model=EventOut)
-def get_event(event_id: int, db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
+@router.get("/{event_id}", response_model=EventOut, dependencies=LOGGED_IN)
+def get_event(event_id: int, db: Session = Depends(get_db)):
     return service.get_event(db, event_id)
 
 
-@router.put("/{event_id}", response_model=EventOut)
-def update_event(
-    event_id: int,
-    data: EventCreate,
-    db: Session = Depends(get_db),
-    _admin: User = Depends(require_admin),
-):
+@router.put("/{event_id}", response_model=EventOut, dependencies=ADMIN_ONLY)
+def update_event(event_id: int, data: EventCreate, db: Session = Depends(get_db)):
     return service.update_event(db, event_id, data)
 
 
-@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
-def delete_event(
-    event_id: int,
-    db: Session = Depends(get_db),
-    _admin: User = Depends(require_admin),
-):
+@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=ADMIN_ONLY)
+def delete_event(event_id: int, db: Session = Depends(get_db)):
     service.delete_event(db, event_id)
 
 
-@router.post("/{event_id}/add-seats", response_model=EventOut)
-def add_seats(
-    event_id: int,
-    data: AddSeatsRequest,
-    db: Session = Depends(get_db),
-    _admin: User = Depends(require_admin),
-):
+@router.post("/{event_id}/add-seats", response_model=EventOut, dependencies=ADMIN_ONLY)
+def add_seats(event_id: int, data: AddSeatsRequest, db: Session = Depends(get_db)):
     return service.add_seats(db, event_id, data.seats)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 96 items

tests/api/test_admin_guard.py ....                                       [  4%]
tests/api/test_current_user.py ......                                    [ 10%]
tests/api/test_event_add_seats.py ..........                             [ 20%]
tests/api/test_event_create.py .....................                     [ 42%]
tests/api/test_event_delete.py ....                                      [ 46%]
tests/api/test_event_detail.py ...                                       [ 50%]
tests/api/test_event_list.py ...                                         [ 53%]
tests/api/test_event_update.py .......                                   [ 60%]
tests/api/test_health.py .                                               [ 61%]
tests/api/test_login.py ...                                              [ 64%]
tests/api/test_register.py ...........                                   [ 76%]
tests/unit/test_config.py ...                                            [ 79%]
tests/unit/test_create_admin.py ..                                       [ 81%]
tests/unit/test_create_admin_script.py ..                                [ 83%]
tests/unit/test_database.py ....                                         [ 87%]
tests/unit/test_event_model.py ....                                      [ 91%]
tests/unit/test_security.py ...                                          [ 94%]
tests/unit/test_time.py ...                                              [ 97%]
tests/unit/test_user_model.py ..                                         [100%]

============================= 96 passed in 11.59s ==============================
```

**Commit** [`9e6d2cf`](https://github.com/Rajat6110/event-booking-tdd-system/commit/9e6d2cf): `refactor: declare event route access with route-level dependencies`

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
app/core/__init__.py           0      0   100%
app/core/config.py             8      0   100%
app/core/database.py          20      4    80%   38-42
app/core/dependencies.py      18      0   100%
app/core/errors.py            13      0   100%
app/core/security.py          22      0   100%
app/core/time.py              18      2    89%   28, 35
app/events/__init__.py         0      0   100%
app/events/models.py          18      0   100%
app/events/router.py          26      0   100%
app/events/schemas.py         36      0   100%
app/events/service.py         45      0   100%
app/main.py                   21      0   100%
--------------------------------------------------------
TOTAL                        322      6    98%
============================= 96 passed in 13.08s ==============================
```

The 6 uncovered lines are the same ones as in Phase 1 (production `get_db`, and the `None` branches in `core/time.py`).

## Smoke test against the real server

```
$ POST /api/events (admin)
{"id":1,"event_code":"ROCK24","name":"Rock Night","venue":"City Arena","category":"concert","starts_at":"2027-01-10T14:00:00Z","ticket_price":"199.99","seats_available":100}  -> 201
$ POST /api/events (same code again)
{"detail":"Event code already exists"}  -> 409
$ POST /api/events/1/add-seats {"seats": 50}
{"id":1,"event_code":"ROCK24","name":"Rock Night","venue":"City Arena","category":"concert","starts_at":"2027-01-10T14:00:00Z","ticket_price":"199.99","seats_available":150}  -> 200
$ GET /api/events
[{"id":1,"event_code":"ROCK24","name":"Rock Night","venue":"City Arena","category":"concert","starts_at":"2027-01-10T14:00:00Z","ticket_price":"199.99","seats_available":150}]  -> 200
$ GET /api/events (no token)
{"detail":"Not authenticated"}  -> 401
$ DELETE /api/events/1
  -> 204
```

## Commits in this phase

```
8a633e1 test: events have unique code, exact price and non-negative seats (red)
c7689fa feat: add Event model (green)
9475c68 test: admin creates an event (red)
3bb5aae feat: create events (green)
3c7959a test: only admins can create events (red)
a9529ab feat: restrict event creation to admins (green)
d2a24d2 test: duplicate event code returns 409, ignoring case and spaces (red)
042695c feat: reject duplicate event codes (green)
9cf01ce test: invalid event data returns 422 (red)
3c1f24c feat: validate event fields (green)
b241eba test: list upcoming events soonest first, login required (red)
2e05b34 feat: list upcoming events (green)
e2eee19 test: event detail returns the event or 404 (red)
40d773b feat: add event detail endpoint (green)
4bae148 test: admin updates an event (red)
eea2db5 feat: update events (green)
c453b82 test: only admins can update events; missing event is 404 (red)
5ac319b feat: restrict event updates to admins (green)
e372458 test: duplicate event code on update returns 409 (red)
b6974cc feat: reject duplicate event codes on update (green)
340ceee refactor: share the event code uniqueness check
9c49663 test: admin deletes an event (red)
7ee1810 feat: delete events (green)
7582738 test: admin adds seats; invalid counts give 422 (red)
c262b8f feat: add seats to an event (green)
9e6d2cf refactor: declare event route access with route-level dependencies
```
