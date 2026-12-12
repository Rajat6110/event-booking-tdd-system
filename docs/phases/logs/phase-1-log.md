# Phase 1 log: authentication

Every step is shown in the order it happened. Test output is copied from the real runs.

## Step 1: password hashing

### Red
A hash must not contain the plain password; verify must accept the right password and reject a wrong one.

`backend/tests/unit/test_security.py`
```python
"""Passwords are stored as one-way hashes, never as plain text."""

from app.core.security import hash_password, verify_password


def test_hash_is_not_the_plain_password():
    hashed = hash_password("s3cret-pass")

    assert hashed != "s3cret-pass"
    assert "s3cret-pass" not in hashed


def test_verify_accepts_the_right_password():
    hashed = hash_password("s3cret-pass")

    assert verify_password("s3cret-pass", hashed) is True


def test_verify_rejects_a_wrong_password():
    hashed = hash_password("s3cret-pass")

    assert verify_password("wrong-pass", hashed) is False
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 5 items / 1 error

==================================== ERRORS ====================================
_________________ ERROR collecting tests/unit/test_security.py _________________
ImportError while importing test module 'backend/tests/unit/test_security.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_security.py:3: in <module>
    from app.core.security import hash_password, verify_password
E   ModuleNotFoundError: No module named 'app.core.security'
=========================== short test summary info ============================
ERROR tests/unit/test_security.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.08s ===============================
```

**Commit** [`033eff1`](https://github.com/Rajat6110/event-booking-tdd-system/commit/033eff1): `test: password hashing hides and verifies passwords (red)`

### Green
Add `pwdlib[argon2]==0.4.2` to `requirements.txt` and the smallest hashing module.

`backend/app/core/security.py`
```python
"""Password hashing helpers."""

from pwdlib import PasswordHash

# Argon2 is the algorithm recommended by the FastAPI security tutorial.
_password_hash = PasswordHash.recommended()


def hash_password(plain_password: str) -> str:
    return _password_hash.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return _password_hash.verify(plain_password, hashed_password)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 8 items

tests/api/test_health.py .                                               [ 12%]
tests/unit/test_database.py ....                                         [ 62%]
tests/unit/test_security.py ...                                          [100%]

============================== 8 passed in 0.35s ===============================
```

**Commit** [`a442d4c`](https://github.com/Rajat6110/event-booking-tdd-system/commit/a442d4c): `feat: hash and verify passwords with Argon2 (green)`

## Step 2: settings

### Red
Settings are read from the environment, have defaults, and the JWT secret has **no** default (a default secret would let anyone forge admin tokens).

`backend/tests/unit/test_config.py`
```python
"""Settings come from environment variables (or a .env file), with safe defaults."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_settings_read_values_from_the_environment(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./other.db")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret")
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15")

    settings = Settings(_env_file=None)

    assert settings.database_url == "sqlite:///./other.db"
    assert settings.jwt_secret_key == "test-secret"
    assert settings.access_token_expire_minutes == 15


def test_settings_have_defaults_for_everything_except_the_secret(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("ACCESS_TOKEN_EXPIRE_MINUTES", raising=False)
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret")

    settings = Settings(_env_file=None)

    assert settings.database_url == "sqlite:///./tickets.db"
    assert settings.jwt_algorithm == "HS256"
    assert settings.access_token_expire_minutes == 60


def test_missing_secret_key_is_an_error(monkeypatch):
    # A default secret would let anyone forge tokens, so there is none.
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)

    with pytest.raises(ValidationError):
        Settings(_env_file=None)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 8 items / 1 error

==================================== ERRORS ====================================
__________________ ERROR collecting tests/unit/test_config.py __________________
ImportError while importing test module 'backend/tests/unit/test_config.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_config.py:6: in <module>
    from app.core.config import Settings
E   ModuleNotFoundError: No module named 'app.core.config'
=========================== short test summary info ============================
ERROR tests/unit/test_config.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.10s ===============================
```

**Commit** [`d6275ea`](https://github.com/Rajat6110/event-booking-tdd-system/commit/d6275ea): `test: settings load from environment with safe defaults (red)`

### Green

`backend/app/core/config.py`
```python
"""Application settings, read from environment variables or a .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "sqlite:///./tickets.db"
    jwt_secret_key: str  # required: no default on purpose
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
```

Plus `backend/.env.example` with placeholder values (the real `.env` is git-ignored).

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 11 items

tests/api/test_health.py .                                               [  9%]
tests/unit/test_config.py ...                                            [ 36%]
tests/unit/test_database.py ....                                         [ 72%]
tests/unit/test_security.py ...                                          [100%]

============================== 11 passed in 0.40s ==============================
```

**Commit** [`c40e4cb`](https://github.com/Rajat6110/event-booking-tdd-system/commit/c40e4cb): `feat: load settings from environment (green)`

## Refactor: make the isolation test independent of model tables
The next step creates real tables in the test database, so the isolation check now looks only for its own `scratch` table instead of expecting zero tables. Behaviour checked is the same.

```diff
diff --git a/backend/tests/unit/test_database.py b/backend/tests/unit/test_database.py
index a5b24b2..f78e946 100644
--- a/backend/tests/unit/test_database.py
+++ b/backend/tests/unit/test_database.py
@@ -13,7 +13,9 @@ def test_foreign_keys_are_enforced(db_session):
 
 
 def _assert_database_starts_empty_then_write_to_it(db_session):
-    assert inspect(db_session.get_bind()).get_table_names() == []
+    # Only look for our scratch table, so model tables created by the
+    # fixture do not affect this check.
+    assert "scratch" not in inspect(db_session.get_bind()).get_table_names()
     db_session.execute(text("CREATE TABLE scratch (id INTEGER PRIMARY KEY)"))
     db_session.execute(text("INSERT INTO scratch (id) VALUES (1)"))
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
collected 11 items

tests/api/test_health.py .                                               [  9%]
tests/unit/test_config.py ...                                            [ 36%]
tests/unit/test_database.py ....                                         [ 72%]
tests/unit/test_security.py ...                                          [100%]

============================== 11 passed in 0.35s ==============================
```

**Commit** [`cc1e845`](https://github.com/Rajat6110/event-booking-tdd-system/commit/cc1e845): `refactor: make database isolation test independent of model tables`

## Step 3: timezone-safe datetimes (review issue #1)

Needed now because `users.created_at` is the first stored datetime.

### Red

`backend/tests/unit/test_time.py`
```python
"""All times are timezone-aware UTC, including after a trip through SQLite.

SQLite stores datetimes as plain text with no time zone. Without care, values
come back "naive" (no zone), and comparing them with an aware "now" raises a
TypeError, which would break every "has the event started?" rule later.
"""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import Column, Integer, MetaData, Table, insert, select
from sqlalchemy.exc import StatementError

from app.core.time import UTCDateTime, utc_now

IST = timezone(timedelta(hours=5, minutes=30))

_metadata = MetaData()
_moments = Table(
    "moments",
    _metadata,
    Column("id", Integer, primary_key=True),
    Column("at", UTCDateTime),
)


@pytest.fixture
def moments(db_session):
    _metadata.create_all(db_session.get_bind())
    return db_session


def test_utc_now_is_timezone_aware_utc():
    assert utc_now().utcoffset() == timedelta(0)


def test_datetime_round_trips_as_aware_utc(moments):
    moments.execute(insert(_moments).values(id=1, at=datetime(2027, 1, 1, 10, 0, tzinfo=IST)))

    loaded = moments.execute(select(_moments.c.at)).scalar_one()

    assert loaded == datetime(2027, 1, 1, 4, 30, tzinfo=timezone.utc)
    assert loaded.utcoffset() == timedelta(0)


def test_naive_datetime_is_rejected(moments):
    with pytest.raises(StatementError, match="timezone"):
        moments.execute(insert(_moments).values(id=1, at=datetime(2027, 1, 1, 10, 0)))
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 11 items / 1 error

==================================== ERRORS ====================================
___________________ ERROR collecting tests/unit/test_time.py ___________________
ImportError while importing test module 'backend/tests/unit/test_time.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_time.py:14: in <module>
    from app.core.time import UTCDateTime, utc_now
E   ModuleNotFoundError: No module named 'app.core.time'
=========================== short test summary info ============================
ERROR tests/unit/test_time.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.11s ===============================
```

**Commit** [`224f567`](https://github.com/Rajat6110/event-booking-tdd-system/commit/224f567): `test: datetimes round-trip through SQLite as aware UTC (red)`

### Green

`backend/app/core/time.py`
```python
"""One place for "what time is it?" and for storing times safely.

Everything is kept in UTC. Tests can replace utc_now() to control the clock.
"""

from datetime import datetime, timezone

from sqlalchemy import DateTime
from sqlalchemy.types import TypeDecorator


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """A datetime column that always stores UTC and always returns aware UTC.

    SQLite drops time zone information, so we convert to UTC before saving
    and re-attach the UTC zone after loading.
    """

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("datetime must include a timezone")
        return value.astimezone(timezone.utc).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=timezone.utc)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 14 items

tests/api/test_health.py .                                               [  7%]
tests/unit/test_config.py ...                                            [ 28%]
tests/unit/test_database.py ....                                         [ 57%]
tests/unit/test_security.py ...                                          [ 78%]
tests/unit/test_time.py ...                                              [100%]

============================== 14 passed in 0.35s ==============================
```

**Commit** [`788dd02`](https://github.com/Rajat6110/event-booking-tdd-system/commit/788dd02): `feat: add utc_now and a UTC-preserving datetime column (green)`

## Step 4: User model

### Red
The `users` table from the data model: unique email, role defaults to `user`, `created_at` stored as aware UTC.

`backend/tests/unit/test_user_model.py`
```python
"""The users table: unique emails, role defaults to "user", creation time recorded."""

from datetime import timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.auth.models import User


def _make_user(email="asha@example.com"):
    return User(name="Asha", email=email, hashed_password="not-a-real-hash")


def test_new_user_gets_an_id_role_user_and_created_at(db_session):
    user = _make_user()
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    assert user.id is not None
    assert user.role == "user"
    assert user.created_at.utcoffset() == timedelta(0)


def test_duplicate_email_is_rejected_by_the_database(db_session):
    db_session.add(_make_user())
    db_session.commit()

    db_session.add(_make_user())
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
collected 14 items / 1 error

==================================== ERRORS ====================================
________________ ERROR collecting tests/unit/test_user_model.py ________________
ImportError while importing test module 'backend/tests/unit/test_user_model.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_user_model.py:8: in <module>
    from app.auth.models import User
E   ModuleNotFoundError: No module named 'app.auth.models'
=========================== short test summary info ============================
ERROR tests/unit/test_user_model.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.10s ===============================
```

**Commit** [`cd1aef0`](https://github.com/Rajat6110/event-booking-tdd-system/commit/cd1aef0): `test: users have unique email, default role and created_at (red)`

### Green
The model, plus one line in the `db_session` fixture so every test database has all tables.

`backend/app/auth/models.py`
```python
"""The User table."""

from datetime import datetime

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.time import UTCDateTime, utc_now


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="user")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
```

```diff
diff --git a/backend/tests/conftest.py b/backend/tests/conftest.py
index 89805fa..dd934d0 100644
--- a/backend/tests/conftest.py
+++ b/backend/tests/conftest.py
@@ -4,7 +4,7 @@ import pytest
 from fastapi.testclient import TestClient
 from sqlalchemy.orm import sessionmaker
 
-from app.core.database import create_db_engine
+from app.core.database import Base, create_db_engine
 from app.main import app
 
 
@@ -23,6 +23,7 @@ def db_session(tmp_path):
     including when several connections use it at once.
     """
     engine = create_db_engine(f"sqlite:///{tmp_path / 'test.db'}")
+    Base.metadata.create_all(engine)
     session = sessionmaker(bind=engine)()
     try:
         yield session
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 16 items

tests/api/test_health.py .                                               [  6%]
tests/unit/test_config.py ...                                            [ 25%]
tests/unit/test_database.py ....                                         [ 50%]
tests/unit/test_security.py ...                                          [ 68%]
tests/unit/test_time.py ...                                              [ 87%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 16 passed in 0.32s ==============================
```

**Commit** [`dffbe0b`](https://github.com/Rajat6110/event-booking-tdd-system/commit/dffbe0b): `feat: add User model (green)`

## Step 5: register

### 5a Red: successful registration
The response is 201 and contains the user, but never the password or its hash.

`backend/tests/api/test_register.py`
```python
"""POST /api/auth/register creates a normal user account."""

REGISTER_URL = "/api/auth/register"


def _payload(**overrides):
    data = {"name": "Asha", "email": "asha@example.com", "password": "s3cret-pass"}
    data.update(overrides)
    return data


def test_register_returns_201_and_the_user_without_password(client):
    response = client.post(REGISTER_URL, json=_payload())

    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["name"] == "Asha"
    assert body["email"] == "asha@example.com"
    assert "password" not in body
    assert "hashed_password" not in body
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 17 items

tests/api/test_health.py .                                               [  5%]
tests/api/test_register.py F                                             [ 11%]
tests/unit/test_config.py ...                                            [ 29%]
tests/unit/test_database.py ....                                         [ 52%]
tests/unit/test_security.py ...                                          [ 70%]
tests/unit/test_time.py ...                                              [ 88%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
___________ test_register_returns_201_and_the_user_without_password ____________
tests/api/test_register.py:15: in test_register_returns_201_and_the_user_without_password
    assert response.status_code == 201
E   assert 404 == 201
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_register.py::test_register_returns_201_and_the_user_without_password
========================= 1 failed, 16 passed in 0.42s =========================
```

**Commit** [`6ee5f14`](https://github.com/Rajat6110/event-booking-tdd-system/commit/6ee5f14): `test: register returns 201 without the password (red)`

### 5a Green
The register endpoint through the layers (schema → service → router), a request-scoped `get_db`, table creation at server start, and `email-validator` (needed by `EmailStr`). The test `client` now uses each test's own database. No `tickets.db` file is created by the tests.

`backend/app/auth/schemas.py`
```python
"""Request and response shapes for authentication."""

from pydantic import BaseModel, ConfigDict, EmailStr


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str


class UserOut(BaseModel):
    """What the API shows about a user. There is no password field on purpose."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: str
```

`backend/app/auth/service.py`
```python
"""Business rules for user accounts."""

from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.schemas import UserCreate
from app.core.security import hash_password


def register_user(db: Session, data: UserCreate) -> User:
    user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
```

`backend/app/auth/router.py`
```python
"""HTTP endpoints for authentication. Thin: they only call the service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth import service
from app.auth.schemas import UserCreate, UserOut
from app.core.database import get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: Session = Depends(get_db)):
    return service.register_user(db, data)
```

`backend/app/main.py`
```python
"""Creates the FastAPI application."""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.auth.router import router as auth_router
from app.core.database import Base, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create any missing tables when the server starts.
    Base.metadata.create_all(engine)
    yield


app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
app.include_router(auth_router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
```

`backend/app/core/database.py`
```python
"""Database connection helpers shared by the whole backend."""

from collections.abc import Iterator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    """Parent class for every table model."""


def create_db_engine(database_url: str) -> Engine:
    """Create an engine for the given database URL.

    SQLite does not enforce foreign keys unless asked to on every new
    connection, so we switch that on here.
    """
    engine = create_engine(database_url)

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


engine = create_db_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine)


def get_db() -> Iterator[Session]:
    """FastAPI dependency: one database session per request, always closed."""
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
```

`backend/tests/conftest.py`
```python
"""Shared pytest fixtures. pytest loads this file automatically."""

import os

# Test settings must be in place before the app is imported, because the app
# reads its settings at import time. The in-memory URL keeps tests from
# creating a real tickets.db; every test then gets its own file database below.
os.environ["JWT_SECRET_KEY"] = "test-secret-key"
os.environ["DATABASE_URL"] = "sqlite://"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.core.database import Base, create_db_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def session_factory(tmp_path):
    """Makes sessions on a brand-new SQLite file that is thrown away after the test.

    A real file (not an in-memory database) behaves like production SQLite,
    including when several connections use it at once.
    """
    engine = create_db_engine(f"sqlite:///{tmp_path / 'test.db'}")
    Base.metadata.create_all(engine)
    yield sessionmaker(bind=engine)
    engine.dispose()


@pytest.fixture
def db_session(session_factory):
    """A session on this test's database, for checking or preparing data."""
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(session_factory):
    """An HTTP client that calls the app directly, using this test's database."""

    def _get_test_db():
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _get_test_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
```

```
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 17 items

tests/api/test_health.py .                                               [  5%]
tests/api/test_register.py .                                             [ 11%]
tests/unit/test_config.py ...                                            [ 29%]
tests/unit/test_database.py ....                                         [ 52%]
tests/unit/test_security.py ...                                          [ 70%]
tests/unit/test_time.py ...                                              [ 88%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 17 passed in 0.46s ==============================
```

**Commit** [`d481053`](https://github.com/Rajat6110/event-booking-tdd-system/commit/d481053): `feat: register new users (green)`

### 5b Red: duplicate email
A second account with the same email gets 409 and a clear message. I added a case check too (`ASHA@Example.com` is the same person as `asha@example.com`), which is a small addition beyond the roadmap.

```python
def test_duplicate_email_returns_409_with_a_clear_message(client):
    client.post(REGISTER_URL, json=_payload())

    response = client.post(REGISTER_URL, json=_payload(name="Someone Else"))

    assert response.status_code == 409
    assert response.json() == {"detail": "Email is already registered"}


def test_duplicate_email_check_ignores_case(client):
    client.post(REGISTER_URL, json=_payload(email="asha@example.com"))

    response = client.post(REGISTER_URL, json=_payload(email="ASHA@Example.com"))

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
collected 19 items

tests/api/test_health.py .                                               [  5%]
tests/api/test_register.py .FF                                           [ 21%]
tests/unit/test_config.py ...                                            [ 36%]
tests/unit/test_database.py ....                                         [ 57%]
tests/unit/test_security.py ...                                          [ 73%]
tests/unit/test_time.py ...                                              [ 89%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
____________ test_duplicate_email_returns_409_with_a_clear_message _____________
.venv/lib/python3.13/site-packages/sqlalchemy/engine/base.py:1977: in _exec_single_context
    self.dialect.do_execute(
.venv/lib/python3.13/site-packages/sqlalchemy/engine/default.py:1192: in do_execute
    cursor.execute(statement, parameters)
E   sqlite3.IntegrityError: UNIQUE constraint failed: users.email

The above exception was the direct cause of the following exception:
tests/api/test_register.py:27: in test_duplicate_email_returns_409_with_a_clear_message
    response = client.post(REGISTER_URL, json=_payload(name="Someone Else"))
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/auth/router.py:15: in register
    return service.register_user(db, data)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/auth/service.py:13: in register_user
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
E   sqlalchemy.exc.IntegrityError: (sqlite3.IntegrityError) UNIQUE constraint failed: users.email
E   [SQL: INSERT INTO users (name, email, hashed_password, role, created_at) VALUES (?, ?, ?, ?, ?)]
E   [parameters: ('Someone Else', 'asha@example.com', '$argon2id$v=19$m=65536,t=3,p=4$462Ck/QwiNp+OYkbm3agwA$zq1ZAsnN8sqM3Ow8/SBPRSy5IY4E3l0OgL5Dc+pBCVI', 'user', '2026-12-12 10:47:02.326197')]
E   (Background on this error at: https://sqlalche.me/e/21/gkpj)
___________________ test_duplicate_email_check_ignores_case ____________________
tests/api/test_register.py:38: in test_duplicate_email_check_ignores_case
    assert response.status_code == 409
E   assert 201 == 409
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_register.py::test_duplicate_email_returns_409_with_a_clear_message
FAILED tests/api/test_register.py::test_duplicate_email_check_ignores_case - ...
========================= 2 failed, 17 passed in 1.12s =========================
```

**Commit** [`089e773`](https://github.com/Rajat6110/event-booking-tdd-system/commit/089e773): `test: duplicate email on register returns 409 (red)`

### 5b Green
A small error module so services raise `ConflictError` without knowing about HTTP, a handler in `main.py` that turns it into `{"detail": ...}`, emails lowercased by the schema, and a duplicate check in the service. (The database's unique constraint still blocks two simultaneous sign-ups with one email; that rare case would return a 500 rather than a 409. I left out the extra handling because no test drives it.)

`backend/app/core/errors.py`
```python
"""Our own error types. Services raise these; main.py turns them into HTTP responses.

Keeping HTTP status codes here means services never need to know about HTTP.
"""


class AppError(Exception):
    status_code = 400

    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


class ConflictError(AppError):
    """The request clashes with existing data, e.g. a duplicate email."""

    status_code = 409
```

```diff
diff --git a/backend/app/auth/schemas.py b/backend/app/auth/schemas.py
index 9693a69..640e1dc 100644
--- a/backend/app/auth/schemas.py
+++ b/backend/app/auth/schemas.py
@@ -1,6 +1,6 @@
 """Request and response shapes for authentication."""
 
-from pydantic import BaseModel, ConfigDict, EmailStr
+from pydantic import BaseModel, ConfigDict, EmailStr, field_validator
 
 
 class UserCreate(BaseModel):
@@ -8,6 +8,12 @@ class UserCreate(BaseModel):
     email: EmailStr
     password: str
 
+    @field_validator("email")
+    @classmethod
+    def lowercase_email(cls, value: str) -> str:
+        # Emails are compared case-insensitively, so store them lowercased.
+        return value.lower()
+
 
 class UserOut(BaseModel):
     """What the API shows about a user. There is no password field on purpose."""
diff --git a/backend/app/auth/service.py b/backend/app/auth/service.py
index fc0cb16..612e791 100644
--- a/backend/app/auth/service.py
+++ b/backend/app/auth/service.py
@@ -1,13 +1,20 @@
 """Business rules for user accounts."""
 
+from sqlalchemy import select
 from sqlalchemy.orm import Session
 
 from app.auth.models import User
 from app.auth.schemas import UserCreate
+from app.core.errors import ConflictError
 from app.core.security import hash_password
 
+EMAIL_TAKEN = "Email is already registered"
+
 
 def register_user(db: Session, data: UserCreate) -> User:
+    if db.scalar(select(User).where(User.email == data.email)) is not None:
+        raise ConflictError(EMAIL_TAKEN)
+
     user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password))
     db.add(user)
     db.commit()
diff --git a/backend/app/main.py b/backend/app/main.py
index f5de499..f718286 100644
--- a/backend/app/main.py
+++ b/backend/app/main.py
@@ -2,10 +2,12 @@
 
 from contextlib import asynccontextmanager
 
-from fastapi import FastAPI
+from fastapi import FastAPI, Request
+from fastapi.responses import JSONResponse
 
 from app.auth.router import router as auth_router
 from app.core.database import Base, engine
+from app.core.errors import AppError
 
 
 @asynccontextmanager
@@ -19,6 +21,11 @@ app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
 app.include_router(auth_router)
 
 
+@app.exception_handler(AppError)
+async def handle_app_error(_request: Request, exc: AppError):
+    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
+
+
 @app.get("/api/health")
 def health():
     return {"status": "ok"}
```


```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 19 items

tests/api/test_health.py .                                               [  5%]
tests/api/test_register.py ...                                           [ 21%]
tests/unit/test_config.py ...                                            [ 36%]
tests/unit/test_database.py ....                                         [ 57%]
tests/unit/test_security.py ...                                          [ 73%]
tests/unit/test_time.py ...                                              [ 89%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 19 passed in 0.56s ==============================
```

**Commit** [`339defd`](https://github.com/Rajat6110/event-booking-tdd-system/commit/339defd): `feat: reject duplicate emails on register (green)`

### 5c Red: invalid input
Bad email, a password under 8 characters, and an empty or blank name all give 422, as does any missing field.

```python
@pytest.mark.parametrize(
    "overrides",
    [
        {"email": "not-an-email"},
        {"password": "short7!"},  # 7 characters; at least 8 are required
        {"name": ""},
        {"name": "   "},
    ],
    ids=["bad-email", "short-password", "empty-name", "blank-name"],
)
def test_invalid_input_returns_422(client, overrides):
    response = client.post(REGISTER_URL, json=_payload(**overrides))

    assert response.status_code == 422


@pytest.mark.parametrize("missing", ["name", "email", "password"])
def test_missing_field_returns_422(client, missing):
    payload = _payload()
    del payload[missing]

    response = client.post(REGISTER_URL, json=payload)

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
collected 26 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_register.py ....FFF...                                    [ 42%]
tests/unit/test_config.py ...                                            [ 53%]
tests/unit/test_database.py ....                                         [ 69%]
tests/unit/test_security.py ...                                          [ 80%]
tests/unit/test_time.py ...                                              [ 92%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
________________ test_invalid_input_returns_422[short-password] ________________
tests/api/test_register.py:56: in test_invalid_input_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
__________________ test_invalid_input_returns_422[empty-name] __________________
tests/api/test_register.py:56: in test_invalid_input_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
__________________ test_invalid_input_returns_422[blank-name] __________________
tests/api/test_register.py:56: in test_invalid_input_returns_422
    assert response.status_code == 422
E   assert 201 == 422
E    +  where 201 = <Response [201 Created]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_register.py::test_invalid_input_returns_422[short-password]
FAILED tests/api/test_register.py::test_invalid_input_returns_422[empty-name]
FAILED tests/api/test_register.py::test_invalid_input_returns_422[blank-name]
========================= 3 failed, 23 passed in 0.95s =========================
```

**Commit** [`51c8bd4`](https://github.com/Rajat6110/event-booking-tdd-system/commit/51c8bd4): `test: invalid register input returns 422 (red)`

Note: `bad-email` and the three missing-field cases already passed in the red run, because Pydantic's `EmailStr` and required fields handle them. They stay as tests to guard that behaviour. The 3 real failures were the short password and the empty or blank name.

### 5c Green

```diff
diff --git a/backend/app/auth/schemas.py b/backend/app/auth/schemas.py
index 640e1dc..f73cf51 100644
--- a/backend/app/auth/schemas.py
+++ b/backend/app/auth/schemas.py
@@ -1,12 +1,16 @@
 """Request and response shapes for authentication."""
 
-from pydantic import BaseModel, ConfigDict, EmailStr, field_validator
+from typing import Annotated
+
+from pydantic import BaseModel, ConfigDict, EmailStr, StringConstraints, field_validator
+
+MIN_PASSWORD_LENGTH = 8
 
 
 class UserCreate(BaseModel):
-    name: str
+    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
     email: EmailStr
-    password: str
+    password: Annotated[str, StringConstraints(min_length=MIN_PASSWORD_LENGTH)]
 
     @field_validator("email")
     @classmethod
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 26 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_register.py ..........                                    [ 42%]
tests/unit/test_config.py ...                                            [ 53%]
tests/unit/test_database.py ....                                         [ 69%]
tests/unit/test_security.py ...                                          [ 80%]
tests/unit/test_time.py ...                                              [ 92%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 26 passed in 0.77s ==============================
```

**Commit** [`6b9e030`](https://github.com/Rajat6110/event-booking-tdd-system/commit/6b9e030): `feat: validate name and password on register (green)`

## Step 6: register always makes role `user`

### Red
Nobody can make themselves an admin by sending `role: admin`.

```python
def test_new_users_always_get_role_user_even_if_they_ask_for_admin(client):
    response = client.post(REGISTER_URL, json=_payload(role="admin"))

    assert response.status_code == 201
    assert response.json()["role"] == "user"
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 27 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_register.py ...........                                   [ 44%]
tests/unit/test_config.py ...                                            [ 55%]
tests/unit/test_database.py ....                                         [ 70%]
tests/unit/test_security.py ...                                          [ 81%]
tests/unit/test_time.py ...                                              [ 92%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 27 passed in 0.82s ==============================
```

**This test passed on its first run, so there is no genuine red here.** The code already does the right thing: `UserCreate` has no `role` field, so Pydantic drops the extra key, and the model defaults to `user`. I did not invent a fake failure. Instead, to prove the test really guards the rule, I temporarily added a `role` field to the schema and passed it to the model (not committed). The test then failed:

```
backend/tests/api/test_register.py:73: AssertionError: assert 'admin' == 'user'
=========================== short test summary info ============================
FAILED tests/api/test_register.py::test_new_users_always_get_role_user_even_if_they_ask_for_admin
========================= 1 failed, 10 passed in 0.41s =========================
```

I reverted that change and committed the test as a guard (`test:` without `(red)`), with no green commit because no code changed.

**Commit** [`4ce9f62`](https://github.com/Rajat6110/event-booking-tdd-system/commit/4ce9f62): `test: register ignores a requested admin role`

## Step 7: login

### 7a Red: correct details return a JWT
The token must be signed with our secret, name the user in `sub` and carry an expiry (`exp`).

`backend/tests/api/test_login.py`
```python
"""POST /api/auth/login exchanges a correct email and password for a JWT."""

import jwt

from app.core.config import settings

LOGIN_URL = "/api/auth/login"


def _register(client, email="asha@example.com", password="s3cret-pass"):
    response = client.post(
        "/api/auth/register", json={"name": "Asha", "email": email, "password": password}
    )
    return response.json()


def test_login_with_correct_details_returns_a_jwt_and_the_user(client):
    user = _register(client)

    response = client.post(LOGIN_URL, json={"email": "asha@example.com", "password": "s3cret-pass"})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == user
    claims = jwt.decode(
        body["access_token"], settings.jwt_secret_key, algorithms=[settings.jwt_algorithm]
    )
    assert claims["sub"] == str(user["id"])
    assert "exp" in claims
```


The first run failed only because the `jwt` package was not installed, which is the wrong reason for a red. So I added `pyjwt==2.15.1` to `requirements.txt` in this same commit (the test needs it to decode tokens) and ran again to get the real failure:

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 28 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_login.py F                                                [  7%]
tests/api/test_register.py ...........                                   [ 46%]
tests/unit/test_config.py ...                                            [ 57%]
tests/unit/test_database.py ....                                         [ 71%]
tests/unit/test_security.py ...                                          [ 82%]
tests/unit/test_time.py ...                                              [ 92%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
__________ test_login_with_correct_details_returns_a_jwt_and_the_user __________
tests/api/test_login.py:22: in test_login_with_correct_details_returns_a_jwt_and_the_user
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_login.py::test_login_with_correct_details_returns_a_jwt_and_the_user
========================= 1 failed, 27 passed in 0.89s =========================
```

**Commit** [`1fcb110`](https://github.com/Rajat6110/event-booking-tdd-system/commit/1fcb110): `test: login with correct details returns a JWT (red)`


### 7a Green
`create_access_token` in `core/security.py`, request and response schemas, a `login` service and route. On purpose, this does **not** check the password yet: no test demands it, and the next red test will.

```diff
diff --git a/backend/app/auth/router.py b/backend/app/auth/router.py
index 2e35cc3..2666528 100644
--- a/backend/app/auth/router.py
+++ b/backend/app/auth/router.py
@@ -4,7 +4,7 @@ from fastapi import APIRouter, Depends, status
 from sqlalchemy.orm import Session
 
 from app.auth import service
-from app.auth.schemas import UserCreate, UserOut
+from app.auth.schemas import LoginRequest, TokenResponse, UserCreate, UserOut
 from app.core.database import get_db
 
 router = APIRouter(prefix="/api/auth", tags=["auth"])
@@ -13,3 +13,9 @@ router = APIRouter(prefix="/api/auth", tags=["auth"])
 @router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
 def register(data: UserCreate, db: Session = Depends(get_db)):
     return service.register_user(db, data)
+
+
+@router.post("/login", response_model=TokenResponse)
+def login(data: LoginRequest, db: Session = Depends(get_db)):
+    token, user = service.login(db, data)
+    return TokenResponse(access_token=token, user=UserOut.model_validate(user))
diff --git a/backend/app/auth/schemas.py b/backend/app/auth/schemas.py
index f73cf51..c2de99c 100644
--- a/backend/app/auth/schemas.py
+++ b/backend/app/auth/schemas.py
@@ -28,3 +28,19 @@ class UserOut(BaseModel):
     name: str
     email: EmailStr
     role: str
+
+
+class LoginRequest(BaseModel):
+    email: EmailStr
+    password: str
+
+    @field_validator("email")
+    @classmethod
+    def lowercase_email(cls, value: str) -> str:
+        return value.lower()
+
+
+class TokenResponse(BaseModel):
+    access_token: str
+    token_type: str = "bearer"
+    user: UserOut
diff --git a/backend/app/auth/service.py b/backend/app/auth/service.py
index 612e791..4cbc0ed 100644
--- a/backend/app/auth/service.py
+++ b/backend/app/auth/service.py
@@ -4,9 +4,9 @@ from sqlalchemy import select
 from sqlalchemy.orm import Session
 
 from app.auth.models import User
-from app.auth.schemas import UserCreate
+from app.auth.schemas import LoginRequest, UserCreate
 from app.core.errors import ConflictError
-from app.core.security import hash_password
+from app.core.security import create_access_token, hash_password
 
 EMAIL_TAKEN = "Email is already registered"
 
@@ -20,3 +20,8 @@ def register_user(db: Session, data: UserCreate) -> User:
     db.commit()
     db.refresh(user)
     return user
+
+
+def login(db: Session, data: LoginRequest) -> tuple[str, User]:
+    user = db.scalar(select(User).where(User.email == data.email))
+    return create_access_token(str(user.id)), user
diff --git a/backend/app/core/security.py b/backend/app/core/security.py
index 2504d3b..c56f230 100644
--- a/backend/app/core/security.py
+++ b/backend/app/core/security.py
@@ -1,7 +1,13 @@
-"""Password hashing helpers."""
+"""Password hashing and login token helpers."""
 
+from datetime import timedelta
+
+import jwt
 from pwdlib import PasswordHash
 
+from app.core.config import settings
+from app.core.time import utc_now
+
 # Argon2 is the algorithm recommended by the FastAPI security tutorial.
 _password_hash = PasswordHash.recommended()
 
@@ -12,3 +18,10 @@ def hash_password(plain_password: str) -> str:
 
 def verify_password(plain_password: str, hashed_password: str) -> bool:
     return _password_hash.verify(plain_password, hashed_password)
+
+
+def create_access_token(subject: str) -> str:
+    """Make a signed login token that names the user and expires."""
+    expires_at = utc_now() + timedelta(minutes=settings.access_token_expire_minutes)
+    claims = {"sub": subject, "exp": expires_at}
+    return jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 28 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_login.py .                                                [  7%]
tests/api/test_register.py ...........                                   [ 46%]
tests/unit/test_config.py ...                                            [ 57%]
tests/unit/test_database.py ....                                         [ 71%]
tests/unit/test_security.py ...                                          [ 82%]
tests/unit/test_time.py ...                                              [ 92%]
tests/unit/test_user_model.py ..                                         [100%]

=============================== warnings summary ===============================
tests/api/test_login.py::test_login_with_correct_details_returns_a_jwt_and_the_user
  backend/.venv/lib/python3.13/site-packages/jwt/api_jwt.py:149: InsecureKeyLengthWarning: The HMAC key is 15 bytes long, which is below the minimum recommended length of 32 bytes for SHA256. See RFC 7518 Section 3.2.
    return self._jws.encode(

tests/api/test_login.py::test_login_with_correct_details_returns_a_jwt_and_the_user
  backend/.venv/lib/python3.13/site-packages/jwt/api_jwt.py:370: InsecureKeyLengthWarning: The HMAC key is 15 bytes long, which is below the minimum recommended length of 32 bytes for SHA256. See RFC 7518 Section 3.2.
    decoded = self.decode_complete(

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
======================== 28 passed, 2 warnings in 0.76s ========================
```

**Commit** [`a4db9ea`](https://github.com/Rajat6110/event-booking-tdd-system/commit/a4db9ea): `feat: issue a JWT on login (green)`

### 7a Refactor: longer test secret
PyJWT warned that the 15-byte test secret is below the recommended 32 bytes for HS256. The test secret is now longer; the warning is gone. (The `.env.example` already tells you to generate a 64-character secret.)

```diff
diff --git a/backend/tests/conftest.py b/backend/tests/conftest.py
index 35f5048..d234f93 100644
--- a/backend/tests/conftest.py
+++ b/backend/tests/conftest.py
@@ -5,7 +5,7 @@ import os
 # Test settings must be in place before the app is imported, because the app
 # reads its settings at import time. The in-memory URL keeps tests from
 # creating a real tickets.db; every test then gets its own file database below.
-os.environ["JWT_SECRET_KEY"] = "test-secret-key"
+os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-at-least-32-bytes-long"
 os.environ["DATABASE_URL"] = "sqlite://"
 
 import pytest  # noqa: E402
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 28 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_login.py .                                                [  7%]
tests/api/test_register.py ...........                                   [ 46%]
tests/unit/test_config.py ...                                            [ 57%]
tests/unit/test_database.py ....                                         [ 71%]
tests/unit/test_security.py ...                                          [ 82%]
tests/unit/test_time.py ...                                              [ 92%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 28 passed in 0.85s ==============================
```

**Commit** [`2d436dc`](https://github.com/Rajat6110/event-booking-tdd-system/commit/2d436dc): `refactor: use a 32+ byte JWT secret in tests`

### 7b Red: wrong password and unknown email
Both give 401 with the **same** message, so the API does not reveal which emails have accounts.

```python
def test_wrong_password_returns_401(client):
    _register(client)

    response = client.post(LOGIN_URL, json={"email": "asha@example.com", "password": "wrong-pass"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Incorrect email or password"}


def test_unknown_email_returns_the_same_401_as_a_wrong_password(client):
    # The same message for both, so attackers cannot discover which emails exist.
    response = client.post(LOGIN_URL, json={"email": "nobody@example.com", "password": "s3cret-pass"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Incorrect email or password"}
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 30 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_login.py .FF                                              [ 13%]
tests/api/test_register.py ...........                                   [ 50%]
tests/unit/test_config.py ...                                            [ 60%]
tests/unit/test_database.py ....                                         [ 73%]
tests/unit/test_security.py ...                                          [ 83%]
tests/unit/test_time.py ...                                              [ 93%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_______________________ test_wrong_password_returns_401 ________________________
tests/api/test_login.py:38: in test_wrong_password_returns_401
    assert response.status_code == 401
E   assert 200 == 401
E    +  where 200 = <Response [200 OK]>.status_code
_________ test_unknown_email_returns_the_same_401_as_a_wrong_password __________
tests/api/test_login.py:44: in test_unknown_email_returns_the_same_401_as_a_wrong_password
    response = client.post(LOGIN_URL, json={"email": "nobody@example.com", "password": "s3cret-pass"})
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
app/auth/router.py:20: in login
    token, user = service.login(db, data)
                  ^^^^^^^^^^^^^^^^^^^^^^^
app/auth/service.py:27: in login
    return create_access_token(str(user.id)), user
                                   ^^^^^^^
E   AttributeError: 'NoneType' object has no attribute 'id'
=========================== short test summary info ============================
FAILED tests/api/test_login.py::test_wrong_password_returns_401 - assert 200 ...
FAILED tests/api/test_login.py::test_unknown_email_returns_the_same_401_as_a_wrong_password
========================= 2 failed, 28 passed in 1.24s =========================
```

**Commit** [`55a02a4`](https://github.com/Rajat6110/event-booking-tdd-system/commit/55a02a4): `test: wrong password and unknown email return the same 401 (red)`

### 7b Green

```diff
diff --git a/backend/app/auth/service.py b/backend/app/auth/service.py
index 4cbc0ed..3f54314 100644
--- a/backend/app/auth/service.py
+++ b/backend/app/auth/service.py
@@ -5,10 +5,11 @@ from sqlalchemy.orm import Session
 
 from app.auth.models import User
 from app.auth.schemas import LoginRequest, UserCreate
-from app.core.errors import ConflictError
-from app.core.security import create_access_token, hash_password
+from app.core.errors import ConflictError, UnauthorizedError
+from app.core.security import create_access_token, hash_password, verify_password
 
 EMAIL_TAKEN = "Email is already registered"
+BAD_LOGIN = "Incorrect email or password"
 
 
 def register_user(db: Session, data: UserCreate) -> User:
@@ -24,4 +25,6 @@ def register_user(db: Session, data: UserCreate) -> User:
 
 def login(db: Session, data: LoginRequest) -> tuple[str, User]:
     user = db.scalar(select(User).where(User.email == data.email))
+    if user is None or not verify_password(data.password, user.hashed_password):
+        raise UnauthorizedError(BAD_LOGIN)
     return create_access_token(str(user.id)), user
diff --git a/backend/app/core/errors.py b/backend/app/core/errors.py
index d483ce5..3d1ecfc 100644
--- a/backend/app/core/errors.py
+++ b/backend/app/core/errors.py
@@ -16,3 +16,9 @@ class ConflictError(AppError):
     """The request clashes with existing data, e.g. a duplicate email."""
 
     status_code = 409
+
+
+class UnauthorizedError(AppError):
+    """The caller is not logged in, or their login details are wrong."""
+
+    status_code = 401
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 30 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_login.py ...                                              [ 13%]
tests/api/test_register.py ...........                                   [ 50%]
tests/unit/test_config.py ...                                            [ 60%]
tests/unit/test_database.py ....                                         [ 73%]
tests/unit/test_security.py ...                                          [ 83%]
tests/unit/test_time.py ...                                              [ 93%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 30 passed in 1.15s ==============================
```

**Commit** [`af766ad`](https://github.com/Rajat6110/event-booking-tdd-system/commit/af766ad): `feat: reject wrong login details with 401 (green)`

### 7b Refactor: one reusable lowercase-email type
`UserCreate` and `LoginRequest` had the same validator copied twice. Both now use one `LowercaseEmail` type.

```diff
diff --git a/backend/app/auth/schemas.py b/backend/app/auth/schemas.py
index c2de99c..59ec60c 100644
--- a/backend/app/auth/schemas.py
+++ b/backend/app/auth/schemas.py
@@ -2,22 +2,19 @@
 
 from typing import Annotated
 
-from pydantic import BaseModel, ConfigDict, EmailStr, StringConstraints, field_validator
+from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, StringConstraints
 
 MIN_PASSWORD_LENGTH = 8
 
+# Emails are compared case-insensitively, so they are always lowercased on the way in.
+LowercaseEmail = Annotated[EmailStr, AfterValidator(str.lower)]
+
 
 class UserCreate(BaseModel):
     name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
-    email: EmailStr
+    email: LowercaseEmail
     password: Annotated[str, StringConstraints(min_length=MIN_PASSWORD_LENGTH)]
 
-    @field_validator("email")
-    @classmethod
-    def lowercase_email(cls, value: str) -> str:
-        # Emails are compared case-insensitively, so store them lowercased.
-        return value.lower()
-
 
 class UserOut(BaseModel):
     """What the API shows about a user. There is no password field on purpose."""
@@ -31,14 +28,9 @@ class UserOut(BaseModel):
 
 
 class LoginRequest(BaseModel):
-    email: EmailStr
+    email: LowercaseEmail
     password: str
 
-    @field_validator("email")
-    @classmethod
-    def lowercase_email(cls, value: str) -> str:
-        return value.lower()
-
 
 class TokenResponse(BaseModel):
     access_token: str
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 30 items

tests/api/test_health.py .                                               [  3%]
tests/api/test_login.py ...                                              [ 13%]
tests/api/test_register.py ...........                                   [ 50%]
tests/unit/test_config.py ...                                            [ 60%]
tests/unit/test_database.py ....                                         [ 73%]
tests/unit/test_security.py ...                                          [ 83%]
tests/unit/test_time.py ...                                              [ 93%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 30 passed in 1.12s ==============================
```

**Commit** [`816dba5`](https://github.com/Rajat6110/event-booking-tdd-system/commit/816dba5): `refactor: share one lowercase email type across auth schemas`

## Step 8: token check (and `GET /api/auth/me`, decision 6)

`/api/auth/me` is the first protected endpoint, so it is the natural place to test the "must be logged in" gatekeeper.

### 8a Red: a valid token identifies the user

`backend/tests/api/test_current_user.py`
```python
"""GET /api/auth/me returns the logged-in user; bad or missing tokens get 401."""

ME_URL = "/api/auth/me"


def _register_and_login(client, email="asha@example.com", password="s3cret-pass"):
    client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": password})
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    return response.json()


def test_me_returns_the_logged_in_user(client):
    login = _register_and_login(client)

    response = client.get(ME_URL, headers={"Authorization": f"Bearer {login['access_token']}"})

    assert response.status_code == 200
    assert response.json() == login["user"]
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 31 items

tests/api/test_current_user.py F                                         [  3%]
tests/api/test_health.py .                                               [  6%]
tests/api/test_login.py ...                                              [ 16%]
tests/api/test_register.py ...........                                   [ 51%]
tests/unit/test_config.py ...                                            [ 61%]
tests/unit/test_database.py ....                                         [ 74%]
tests/unit/test_security.py ...                                          [ 83%]
tests/unit/test_time.py ...                                              [ 93%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
______________________ test_me_returns_the_logged_in_user ______________________
tests/api/test_current_user.py:17: in test_me_returns_the_logged_in_user
    assert response.status_code == 200
E   assert 404 == 200
E    +  where 404 = <Response [404 Not Found]>.status_code
=========================== short test summary info ============================
FAILED tests/api/test_current_user.py::test_me_returns_the_logged_in_user - a...
========================= 1 failed, 30 passed in 1.28s =========================
```

**Commit** [`33be9d8`](https://github.com/Rajat6110/event-booking-tdd-system/commit/33be9d8): `test: me endpoint returns the logged-in user (red)`

### 8a Green
`decode_access_token` in `core/security.py`, a `get_current_user` dependency in `core/dependencies.py`, and the route. Error handling for bad tokens comes with the next red test.

`backend/app/core/dependencies.py`
```python
"""Reusable gatekeepers that FastAPI runs before a route."""

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.models import User
from app.core.database import get_db
from app.core.security import decode_access_token

_bearer = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """Must be logged in: turns the Bearer token into the matching user."""
    user_id = decode_access_token(credentials.credentials)
    return db.get(User, int(user_id))
```

```diff
diff --git a/backend/app/auth/router.py b/backend/app/auth/router.py
index 2666528..57ae9eb 100644
--- a/backend/app/auth/router.py
+++ b/backend/app/auth/router.py
@@ -4,8 +4,10 @@ from fastapi import APIRouter, Depends, status
 from sqlalchemy.orm import Session
 
 from app.auth import service
+from app.auth.models import User
 from app.auth.schemas import LoginRequest, TokenResponse, UserCreate, UserOut
 from app.core.database import get_db
+from app.core.dependencies import get_current_user
 
 router = APIRouter(prefix="/api/auth", tags=["auth"])
 
@@ -19,3 +21,8 @@ def register(data: UserCreate, db: Session = Depends(get_db)):
 def login(data: LoginRequest, db: Session = Depends(get_db)):
     token, user = service.login(db, data)
     return TokenResponse(access_token=token, user=UserOut.model_validate(user))
+
+
+@router.get("/me", response_model=UserOut)
+def me(current_user: User = Depends(get_current_user)):
+    return current_user
diff --git a/backend/app/core/security.py b/backend/app/core/security.py
index c56f230..a937eef 100644
--- a/backend/app/core/security.py
+++ b/backend/app/core/security.py
@@ -25,3 +25,9 @@ def create_access_token(subject: str) -> str:
     expires_at = utc_now() + timedelta(minutes=settings.access_token_expire_minutes)
     claims = {"sub": subject, "exp": expires_at}
     return jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
+
+
+def decode_access_token(token: str) -> str:
+    """Return the user id stored in a login token."""
+    claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
+    return claims["sub"]
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 31 items

tests/api/test_current_user.py .                                         [  3%]
tests/api/test_health.py .                                               [  6%]
tests/api/test_login.py ...                                              [ 16%]
tests/api/test_register.py ...........                                   [ 51%]
tests/unit/test_config.py ...                                            [ 61%]
tests/unit/test_database.py ....                                         [ 74%]
tests/unit/test_security.py ...                                          [ 83%]
tests/unit/test_time.py ...                                              [ 93%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 31 passed in 1.30s ==============================
```

**Commit** [`e0fed79`](https://github.com/Rajat6110/event-booking-tdd-system/commit/e0fed79): `feat: add get_current_user dependency and me endpoint (green)`

### 8b Red: missing and bad tokens
No token, a garbage token, an expired token, a token signed with a different secret (a forgery), and a valid token for a user that does not exist all give 401. I added the last two beyond the roadmap's three because they are the realistic attacks.

```python
def _token(sub="1", expires_in=timedelta(minutes=5), secret=None):
    claims = {"sub": sub, "exp": utc_now() + expires_in}
    return jwt.encode(claims, secret or settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def test_no_token_returns_401(client):
    response = client.get(ME_URL)

    assert response.status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        "garbage",
        _token(expires_in=timedelta(minutes=-1)),
        _token(secret="someone-elses-secret-that-is-32-bytes-long"),
        _token(sub="999"),  # well-formed, but no such user
    ],
    ids=["garbage", "expired", "wrong-signature", "unknown-user"],
)
def test_bad_tokens_return_401_with_a_clear_message(client, token):
    _register_and_login(client)

    response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Could not validate credentials"}
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 36 items

tests/api/test_current_user.py ..FFFF                                    [ 16%]
tests/api/test_health.py .                                               [ 19%]
tests/api/test_login.py ...                                              [ 27%]
tests/api/test_register.py ...........                                   [ 58%]
tests/unit/test_config.py ...                                            [ 66%]
tests/unit/test_database.py ....                                         [ 77%]
tests/unit/test_security.py ...                                          [ 86%]
tests/unit/test_time.py ...                                              [ 94%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
___________ test_bad_tokens_return_401_with_a_clear_message[garbage] ___________
.venv/lib/python3.13/site-packages/jwt/api_jws.py:364: in _load
    signing_input, crypto_segment = jwt.rsplit(b".", 1)
    ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
E   ValueError: not enough values to unpack (expected 2, got 1)

The above exception was the direct cause of the following exception:
tests/api/test_current_user.py:53: in test_bad_tokens_return_401_with_a_clear_message
    response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1113: in get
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
.venv/lib/python3.13/site-packages/fastapi/routing.py:535: in app
    solved_result = await solve_dependencies(
.venv/lib/python3.13/site-packages/fastapi/dependencies/utils.py:805: in solve_dependencies
    solved = await run_in_threadpool(call, **solved_result.values)
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/core/dependencies.py:19: in get_current_user
    user_id = decode_access_token(credentials.credentials)
              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/core/security.py:32: in decode_access_token
    claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:370: in decode
    decoded = self.decode_complete(
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:267: in decode_complete
    decoded = self._jws.decode_complete(
.venv/lib/python3.13/site-packages/jwt/api_jws.py:252: in decode_complete
    payload, signing_input, header, signature = self._load(jwt)
                                                ^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/jwt/api_jws.py:367: in _load
    raise DecodeError("Not enough segments") from err
E   jwt.exceptions.DecodeError: Not enough segments
___________ test_bad_tokens_return_401_with_a_clear_message[expired] ___________
tests/api/test_current_user.py:53: in test_bad_tokens_return_401_with_a_clear_message
    response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1113: in get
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
.venv/lib/python3.13/site-packages/fastapi/routing.py:535: in app
    solved_result = await solve_dependencies(
.venv/lib/python3.13/site-packages/fastapi/dependencies/utils.py:805: in solve_dependencies
    solved = await run_in_threadpool(call, **solved_result.values)
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/core/dependencies.py:19: in get_current_user
    user_id = decode_access_token(credentials.credentials)
              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/core/security.py:32: in decode_access_token
    claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:370: in decode
    decoded = self.decode_complete(
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:277: in decode_complete
    self._validate_claims(
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:410: in _validate_claims
    self._validate_exp(payload, now, leeway)
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:513: in _validate_exp
    raise ExpiredSignatureError("Signature has expired")
E   jwt.exceptions.ExpiredSignatureError: Signature has expired
_______ test_bad_tokens_return_401_with_a_clear_message[wrong-signature] _______
tests/api/test_current_user.py:53: in test_bad_tokens_return_401_with_a_clear_message
    response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1113: in get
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
.venv/lib/python3.13/site-packages/fastapi/routing.py:535: in app
    solved_result = await solve_dependencies(
.venv/lib/python3.13/site-packages/fastapi/dependencies/utils.py:805: in solve_dependencies
    solved = await run_in_threadpool(call, **solved_result.values)
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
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
app/core/dependencies.py:19: in get_current_user
    user_id = decode_access_token(credentials.credentials)
              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
app/core/security.py:32: in decode_access_token
    claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:370: in decode
    decoded = self.decode_complete(
.venv/lib/python3.13/site-packages/jwt/api_jwt.py:267: in decode_complete
    decoded = self._jws.decode_complete(
.venv/lib/python3.13/site-packages/jwt/api_jws.py:278: in decode_complete
    self._verify_signature(
.venv/lib/python3.13/site-packages/jwt/api_jws.py:446: in _verify_signature
    raise InvalidSignatureError("Signature verification failed")
E   jwt.exceptions.InvalidSignatureError: Signature verification failed
________ test_bad_tokens_return_401_with_a_clear_message[unknown-user] _________
tests/api/test_current_user.py:53: in test_bad_tokens_return_401_with_a_clear_message
    response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
.venv/lib/python3.13/site-packages/httpx2/_client.py:1113: in get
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
.venv/lib/python3.13/site-packages/fastapi/routing.py:791: in app
    content = await serialize_response(
.venv/lib/python3.13/site-packages/fastapi/routing.py:359: in serialize_response
    raise ResponseValidationError(
E   fastapi.exceptions.ResponseValidationError: 1 validation error:
E     {'type': 'model_attributes_type', 'loc': ('response',), 'msg': 'Input should be a valid dictionary or object to extract fields from', 'input': None}
E   
E     File "backend/app/auth/router.py", line 26, in me
E       GET /api/auth/me
=========================== short test summary info ============================
FAILED tests/api/test_current_user.py::test_bad_tokens_return_401_with_a_clear_message[garbage]
FAILED tests/api/test_current_user.py::test_bad_tokens_return_401_with_a_clear_message[expired]
FAILED tests/api/test_current_user.py::test_bad_tokens_return_401_with_a_clear_message[wrong-signature]
FAILED tests/api/test_current_user.py::test_bad_tokens_return_401_with_a_clear_message[unknown-user]
========================= 4 failed, 32 passed in 3.02s =========================
```

**Commit** [`60db54a`](https://github.com/Rajat6110/event-booking-tdd-system/commit/60db54a): `test: missing, bad and expired tokens return 401 (red)`

Note: `test_no_token_returns_401` already passed in the red run, because FastAPI's `HTTPBearer` rejects a request with no `Authorization` header. The 4 real failures are shown above: unhandled PyJWT errors (which would be 500s) and a missing user.

### 8b Green

```diff
diff --git a/backend/app/core/dependencies.py b/backend/app/core/dependencies.py
index 6573fc5..b636756 100644
--- a/backend/app/core/dependencies.py
+++ b/backend/app/core/dependencies.py
@@ -6,7 +6,8 @@ from sqlalchemy.orm import Session
 
 from app.auth.models import User
 from app.core.database import get_db
-from app.core.security import decode_access_token
+from app.core.errors import UnauthorizedError
+from app.core.security import INVALID_TOKEN, decode_access_token
 
 _bearer = HTTPBearer()
 
@@ -17,4 +18,7 @@ def get_current_user(
 ) -> User:
     """Must be logged in: turns the Bearer token into the matching user."""
     user_id = decode_access_token(credentials.credentials)
-    return db.get(User, int(user_id))
+    user = db.get(User, int(user_id))
+    if user is None:
+        raise UnauthorizedError(INVALID_TOKEN)
+    return user
diff --git a/backend/app/core/security.py b/backend/app/core/security.py
index a937eef..1dd36cc 100644
--- a/backend/app/core/security.py
+++ b/backend/app/core/security.py
@@ -6,6 +6,7 @@ import jwt
 from pwdlib import PasswordHash
 
 from app.core.config import settings
+from app.core.errors import UnauthorizedError
 from app.core.time import utc_now
 
 # Argon2 is the algorithm recommended by the FastAPI security tutorial.
@@ -27,7 +28,17 @@ def create_access_token(subject: str) -> str:
     return jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
 
 
+INVALID_TOKEN = "Could not validate credentials"
+
+
 def decode_access_token(token: str) -> str:
-    """Return the user id stored in a login token."""
-    claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
+    """Return the user id stored in a login token.
+
+    Garbage, forged (wrong signature) and expired tokens all raise
+    UnauthorizedError. PyJWT checks the signature and expiry for us.
+    """
+    try:
+        claims = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
+    except jwt.InvalidTokenError:
+        raise UnauthorizedError(INVALID_TOKEN) from None
     return claims["sub"]
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 36 items

tests/api/test_current_user.py ......                                    [ 16%]
tests/api/test_health.py .                                               [ 19%]
tests/api/test_login.py ...                                              [ 27%]
tests/api/test_register.py ...........                                   [ 58%]
tests/unit/test_config.py ...                                            [ 66%]
tests/unit/test_database.py ....                                         [ 77%]
tests/unit/test_security.py ...                                          [ 86%]
tests/unit/test_time.py ...                                              [ 94%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 36 passed in 1.83s ==============================
```

**Commit** [`d23e3b9`](https://github.com/Rajat6110/event-booking-tdd-system/commit/d23e3b9): `feat: reject missing, invalid and expired tokens with 401 (green)`


## Step 9: admin guard

### 9a Red: `require_admin`
There are no admin-only endpoints until Phase 2, so the test mounts a tiny admin-only route on a throwaway app that shares the test database and error handler. A normal user gets 403; an admin gets through; no token is still 401 (not logged in comes before not allowed).

`backend/tests/api/test_admin_guard.py`
```python
"""require_admin lets admins through and turns normal users away with 403.

There are no real admin-only endpoints until Phase 2, so this test mounts a
tiny admin-only route on a throwaway app, using the same test database.
"""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.auth.models import User
from app.core.database import get_db
from app.core.dependencies import require_admin
from app.core.errors import AppError
from app.main import app as real_app
from app.main import handle_app_error


@pytest.fixture
def guarded_client(client):
    # `client` has already pointed get_db at this test's database.
    test_app = FastAPI()
    test_app.add_exception_handler(AppError, handle_app_error)
    test_app.dependency_overrides[get_db] = real_app.dependency_overrides[get_db]

    @test_app.get("/admin-only")
    def admin_only(_admin: User = Depends(require_admin)):
        return {"ok": True}

    return TestClient(test_app)


def _register_and_login(client, email="asha@example.com", password="s3cret-pass"):
    client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": password})
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_normal_user_gets_403(client, guarded_client):
    headers = _register_and_login(client)

    response = guarded_client.get("/admin-only", headers=headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Admin access required"}


def test_admin_gets_through(client, guarded_client, db_session):
    headers = _register_and_login(client)
    db_session.execute(update(User).values(role="admin"))
    db_session.commit()

    response = guarded_client.get("/admin-only", headers=headers)

    assert response.status_code == 200


def test_no_token_gets_401_not_403(guarded_client):
    response = guarded_client.get("/admin-only")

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
collected 36 items / 1 error

==================================== ERRORS ====================================
________________ ERROR collecting tests/api/test_admin_guard.py ________________
ImportError while importing test module 'backend/tests/api/test_admin_guard.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_admin_guard.py:14: in <module>
    from app.core.dependencies import require_admin
E   ImportError: cannot import name 'require_admin' from 'app.core.dependencies' (backend/app/core/dependencies.py)
=========================== short test summary info ============================
ERROR tests/api/test_admin_guard.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.11s ===============================
```

**Commit** [`d8586ab`](https://github.com/Rajat6110/event-booking-tdd-system/commit/d8586ab): `test: admin guard returns 403 for normal users (red)`

### 9a Green

```diff
diff --git a/backend/app/core/dependencies.py b/backend/app/core/dependencies.py
index b636756..99a6ae1 100644
--- a/backend/app/core/dependencies.py
+++ b/backend/app/core/dependencies.py
@@ -6,7 +6,7 @@ from sqlalchemy.orm import Session
 
 from app.auth.models import User
 from app.core.database import get_db
-from app.core.errors import UnauthorizedError
+from app.core.errors import ForbiddenError, UnauthorizedError
 from app.core.security import INVALID_TOKEN, decode_access_token
 
 _bearer = HTTPBearer()
@@ -22,3 +22,10 @@ def get_current_user(
     if user is None:
         raise UnauthorizedError(INVALID_TOKEN)
     return user
+
+
+def require_admin(current_user: User = Depends(get_current_user)) -> User:
+    """Must be an admin. Runs get_current_user first, so no token is still 401."""
+    if current_user.role != "admin":
+        raise ForbiddenError("Admin access required")
+    return current_user
diff --git a/backend/app/core/errors.py b/backend/app/core/errors.py
index 3d1ecfc..4fc64de 100644
--- a/backend/app/core/errors.py
+++ b/backend/app/core/errors.py
@@ -22,3 +22,9 @@ class UnauthorizedError(AppError):
     """The caller is not logged in, or their login details are wrong."""
 
     status_code = 401
+
+
+class ForbiddenError(AppError):
+    """The caller is logged in but not allowed to do this."""
+
+    status_code = 403
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 39 items

tests/api/test_admin_guard.py ...                                        [  7%]
tests/api/test_current_user.py ......                                    [ 23%]
tests/api/test_health.py .                                               [ 25%]
tests/api/test_login.py ...                                              [ 33%]
tests/api/test_register.py ...........                                   [ 61%]
tests/unit/test_config.py ...                                            [ 69%]
tests/unit/test_database.py ....                                         [ 79%]
tests/unit/test_security.py ...                                          [ 87%]
tests/unit/test_time.py ...                                              [ 94%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 39 passed in 2.38s ==============================
```

**Commit** [`cd243a8`](https://github.com/Rajat6110/event-booking-tdd-system/commit/cd243a8): `feat: add require_admin guard (green)`

### 9a Refactor: one shared sign-up-and-login fixture
Two test files had their own copy of a register-then-login helper. It is now one `register_and_login` fixture in `conftest.py`, which later phases will reuse for every protected endpoint.

```diff
diff --git a/backend/tests/api/test_admin_guard.py b/backend/tests/api/test_admin_guard.py
index b9826d8..f8b4ece 100644
--- a/backend/tests/api/test_admin_guard.py
+++ b/backend/tests/api/test_admin_guard.py
@@ -31,14 +31,8 @@ def guarded_client(client):
     return TestClient(test_app)
 
 
-def _register_and_login(client, email="asha@example.com", password="s3cret-pass"):
-    client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": password})
-    response = client.post("/api/auth/login", json={"email": email, "password": password})
-    return {"Authorization": f"Bearer {response.json()['access_token']}"}
-
-
-def test_normal_user_gets_403(client, guarded_client):
-    headers = _register_and_login(client)
+def test_normal_user_gets_403(guarded_client, register_and_login):
+    headers = register_and_login()["headers"]
 
     response = guarded_client.get("/admin-only", headers=headers)
 
@@ -46,8 +40,8 @@ def test_normal_user_gets_403(client, guarded_client):
     assert response.json() == {"detail": "Admin access required"}
 
 
-def test_admin_gets_through(client, guarded_client, db_session):
-    headers = _register_and_login(client)
+def test_admin_gets_through(guarded_client, register_and_login, db_session):
+    headers = register_and_login()["headers"]
     db_session.execute(update(User).values(role="admin"))
     db_session.commit()
 
diff --git a/backend/tests/api/test_current_user.py b/backend/tests/api/test_current_user.py
index 57d8fc3..0f2c11a 100644
--- a/backend/tests/api/test_current_user.py
+++ b/backend/tests/api/test_current_user.py
@@ -11,16 +11,10 @@ from app.core.time import utc_now
 ME_URL = "/api/auth/me"
 
 
-def _register_and_login(client, email="asha@example.com", password="s3cret-pass"):
-    client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": password})
-    response = client.post("/api/auth/login", json={"email": email, "password": password})
-    return response.json()
+def test_me_returns_the_logged_in_user(client, register_and_login):
+    login = register_and_login()
 
-
-def test_me_returns_the_logged_in_user(client):
-    login = _register_and_login(client)
-
-    response = client.get(ME_URL, headers={"Authorization": f"Bearer {login['access_token']}"})
+    response = client.get(ME_URL, headers=login["headers"])
 
     assert response.status_code == 200
     assert response.json() == login["user"]
@@ -47,8 +41,8 @@ def test_no_token_returns_401(client):
     ],
     ids=["garbage", "expired", "wrong-signature", "unknown-user"],
 )
-def test_bad_tokens_return_401_with_a_clear_message(client, token):
-    _register_and_login(client)
+def test_bad_tokens_return_401_with_a_clear_message(client, register_and_login, token):
+    register_and_login()
 
     response = client.get(ME_URL, headers={"Authorization": f"Bearer {token}"})
 
diff --git a/backend/tests/conftest.py b/backend/tests/conftest.py
index d234f93..bd791e0 100644
--- a/backend/tests/conftest.py
+++ b/backend/tests/conftest.py
@@ -54,3 +54,17 @@ def client(session_factory):
     with TestClient(app) as test_client:
         yield test_client
     app.dependency_overrides.clear()
+
+
+@pytest.fixture
+def register_and_login(client):
+    """Returns a helper that signs up a user, logs in, and gives back the login
+    response plus ready-to-use Authorization headers."""
+
+    def _register_and_login(email="asha@example.com", password="s3cret-pass", name="Asha"):
+        client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
+        login = client.post("/api/auth/login", json={"email": email, "password": password}).json()
+        login["headers"] = {"Authorization": f"Bearer {login['access_token']}"}
+        return login
+
+    return _register_and_login
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 39 items

tests/api/test_admin_guard.py ...                                        [  7%]
tests/api/test_current_user.py ......                                    [ 23%]
tests/api/test_health.py .                                               [ 25%]
tests/api/test_login.py ...                                              [ 33%]
tests/api/test_register.py ...........                                   [ 61%]
tests/unit/test_config.py ...                                            [ 69%]
tests/unit/test_database.py ....                                         [ 79%]
tests/unit/test_security.py ...                                          [ 87%]
tests/unit/test_time.py ...                                              [ 94%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 39 passed in 2.22s ==============================
```

**Commit** [`7a03da2`](https://github.com/Rajat6110/event-booking-tdd-system/commit/7a03da2): `refactor: share a register_and_login fixture across API tests`

### 9b Red: creating admins
`create_admin_user` is the only code path that makes an admin. The account it makes must be able to log in and pass the guard.

`backend/tests/unit/test_create_admin.py`
```python
"""Admins are only ever created by the create_admin_user service (used by the script)."""

import pytest

from app.auth.service import create_admin_user
from app.core.errors import ConflictError
from app.core.security import verify_password


def test_create_admin_user_makes_an_admin_with_a_hashed_password(db_session):
    admin = create_admin_user(db_session, name="Root", email="Root@Example.com", password="adm1n-pass")

    assert admin.id is not None
    assert admin.role == "admin"
    assert admin.email == "root@example.com"
    assert verify_password("adm1n-pass", admin.hashed_password)


def test_create_admin_user_rejects_an_existing_email(db_session):
    create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")

    with pytest.raises(ConflictError):
        create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")
```

Added to `backend/tests/api/test_admin_guard.py`:
```python
def test_admin_created_by_create_admin_user_can_log_in_and_pass(client, guarded_client, db_session):
    from app.auth.service import create_admin_user

    create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")
    login = client.post(
        "/api/auth/login", json={"email": "root@example.com", "password": "adm1n-pass"}
    ).json()

    response = guarded_client.get(
        "/admin-only", headers={"Authorization": f"Bearer {login['access_token']}"}
    )

    assert login["user"]["role"] == "admin"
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
collected 40 items / 1 error

==================================== ERRORS ====================================
_______________ ERROR collecting tests/unit/test_create_admin.py _______________
ImportError while importing test module 'backend/tests/unit/test_create_admin.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/unit/test_create_admin.py:5: in <module>
    from app.auth.service import create_admin_user
E   ImportError: cannot import name 'create_admin_user' from 'app.auth.service' (backend/app/auth/service.py)
=========================== short test summary info ============================
ERROR tests/unit/test_create_admin.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.14s ===============================
```

**Commit** [`2878ea7`](https://github.com/Rajat6110/event-booking-tdd-system/commit/2878ea7): `test: create_admin_user makes an admin who passes the guard (red)`

### 9b Green

```diff
diff --git a/backend/app/auth/service.py b/backend/app/auth/service.py
index 3f54314..621a117 100644
--- a/backend/app/auth/service.py
+++ b/backend/app/auth/service.py
@@ -28,3 +28,15 @@ def login(db: Session, data: LoginRequest) -> tuple[str, User]:
     if user is None or not verify_password(data.password, user.hashed_password):
         raise UnauthorizedError(BAD_LOGIN)
     return create_access_token(str(user.id)), user
+
+
+def create_admin_user(db: Session, name: str, email: str, password: str) -> User:
+    email = email.lower()
+    if db.scalar(select(User).where(User.email == email)) is not None:
+        raise ConflictError(EMAIL_TAKEN)
+
+    admin = User(name=name, email=email, hashed_password=hash_password(password), role="admin")
+    db.add(admin)
+    db.commit()
+    db.refresh(admin)
+    return admin
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 42 items

tests/api/test_admin_guard.py ....                                       [  9%]
tests/api/test_current_user.py ......                                    [ 23%]
tests/api/test_health.py .                                               [ 26%]
tests/api/test_login.py ...                                              [ 33%]
tests/api/test_register.py ...........                                   [ 59%]
tests/unit/test_config.py ...                                            [ 66%]
tests/unit/test_create_admin.py ..                                       [ 71%]
tests/unit/test_database.py ....                                         [ 80%]
tests/unit/test_security.py ...                                          [ 88%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 42 passed in 2.63s ==============================
```

**Commit** [`3d0594f`](https://github.com/Rajat6110/event-booking-tdd-system/commit/3d0594f): `feat: add create_admin_user service (green)`

### 9b Refactor: one place that creates users
`register_user` and `create_admin_user` repeated the same duplicate check and insert. Both now call one private `_create_user`, and only the role differs.

```diff
diff --git a/backend/app/auth/service.py b/backend/app/auth/service.py
index 621a117..93d8a24 100644
--- a/backend/app/auth/service.py
+++ b/backend/app/auth/service.py
@@ -12,17 +12,22 @@ EMAIL_TAKEN = "Email is already registered"
 BAD_LOGIN = "Incorrect email or password"
 
 
-def register_user(db: Session, data: UserCreate) -> User:
-    if db.scalar(select(User).where(User.email == data.email)) is not None:
+def _create_user(db: Session, name: str, email: str, password: str, role: str) -> User:
+    if db.scalar(select(User).where(User.email == email)) is not None:
         raise ConflictError(EMAIL_TAKEN)
 
-    user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password))
+    user = User(name=name, email=email, hashed_password=hash_password(password), role=role)
     db.add(user)
     db.commit()
     db.refresh(user)
     return user
 
 
+def register_user(db: Session, data: UserCreate) -> User:
+    """Public sign-up. Always a normal user: the role is never taken from the request."""
+    return _create_user(db, data.name, data.email, data.password, role="user")
+
+
 def login(db: Session, data: LoginRequest) -> tuple[str, User]:
     user = db.scalar(select(User).where(User.email == data.email))
     if user is None or not verify_password(data.password, user.hashed_password):
@@ -31,12 +36,5 @@ def login(db: Session, data: LoginRequest) -> tuple[str, User]:
 
 
 def create_admin_user(db: Session, name: str, email: str, password: str) -> User:
-    email = email.lower()
-    if db.scalar(select(User).where(User.email == email)) is not None:
-        raise ConflictError(EMAIL_TAKEN)
-
-    admin = User(name=name, email=email, hashed_password=hash_password(password), role="admin")
-    db.add(admin)
-    db.commit()
-    db.refresh(admin)
-    return admin
+    """The only way to make an admin. Used by scripts/create_admin.py, never by an endpoint."""
+    return _create_user(db, name, email.lower(), password, role="admin")
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 42 items

tests/api/test_admin_guard.py ....                                       [  9%]
tests/api/test_current_user.py ......                                    [ 23%]
tests/api/test_health.py .                                               [ 26%]
tests/api/test_login.py ...                                              [ 33%]
tests/api/test_register.py ...........                                   [ 59%]
tests/unit/test_config.py ...                                            [ 66%]
tests/unit/test_create_admin.py ..                                       [ 71%]
tests/unit/test_database.py ....                                         [ 80%]
tests/unit/test_security.py ...                                          [ 88%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 42 passed in 2.69s ==============================
```

**Commit** [`f750927`](https://github.com/Rajat6110/event-booking-tdd-system/commit/f750927): `refactor: share user creation between sign-up and admin creation`

### 9c Red: the `create_admin` command
The test runs the script exactly as you would, in its own process against a throwaway database file, then checks the database.

`backend/tests/unit/test_create_admin_script.py`
```python
"""scripts/create_admin.py is the command you run to make the first admin.

It is run here exactly as you would run it, in a separate process, against a
throwaway database file.
"""

import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.core.database import create_db_engine

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _run_script(db_url, *args):
    env = {**os.environ, "DATABASE_URL": db_url}
    return subprocess.run(
        [sys.executable, "-m", "scripts.create_admin", *args],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
    )


def test_script_creates_an_admin_in_the_database(tmp_path):
    db_url = f"sqlite:///{tmp_path / 'admin.db'}"

    result = _run_script(db_url, "--name", "Root", "--email", "root@example.com", "--password", "adm1n-pass")

    assert result.returncode == 0, result.stderr
    assert "Admin created: root@example.com" in result.stdout
    with Session(create_db_engine(db_url)) as db:
        admin = db.scalar(select(User).where(User.email == "root@example.com"))
    assert admin.role == "admin"


def test_script_fails_cleanly_when_the_email_exists(tmp_path):
    db_url = f"sqlite:///{tmp_path / 'admin.db'}"
    args = ("--name", "Root", "--email", "root@example.com", "--password", "adm1n-pass")
    _run_script(db_url, *args)

    result = _run_script(db_url, *args)

    assert result.returncode == 1
    assert "Email is already registered" in result.stderr
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 44 items

tests/api/test_admin_guard.py ....                                       [  9%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_health.py .                                               [ 25%]
tests/api/test_login.py ...                                              [ 31%]
tests/api/test_register.py ...........                                   [ 56%]
tests/unit/test_config.py ...                                            [ 63%]
tests/unit/test_create_admin.py ..                                       [ 68%]
tests/unit/test_create_admin_script.py FF                                [ 72%]
tests/unit/test_database.py ....                                         [ 81%]
tests/unit/test_security.py ...                                          [ 88%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

=================================== FAILURES ===================================
_________________ test_script_creates_an_admin_in_the_database _________________
tests/unit/test_create_admin_script.py:37: in test_script_creates_an_admin_in_the_database
    assert result.returncode == 0, result.stderr
E   AssertionError: backend/.venv/bin/python3: Error while finding module specification for 'scripts.create_admin' (ModuleNotFoundError: No module named 'scripts')
E     
E   assert 1 == 0
E    +  where 1 = CompletedProcess(args=['backend/.venv/bin/python3', '-m', 'scripts.create_admin', ...rror while finding module specification for 'scripts.create_admin' (ModuleNotFoundError: No module named 'scripts')\n").returncode
_______________ test_script_fails_cleanly_when_the_email_exists ________________
tests/unit/test_create_admin_script.py:52: in test_script_fails_cleanly_when_the_email_exists
    assert "Email is already registered" in result.stderr
E   assert 'Email is already registered' in "backend/.venv/bin/python3: Error while finding module specification for 'scripts.create_admin' (ModuleNotFoundError: No module named 'scripts')\n"
E    +  where "backend/.venv/bin/python3: Error while finding module specification for 'scripts.create_admin' (ModuleNotFoundError: No module named 'scripts')\n" = CompletedProcess(args=['backend/.venv/bin/python3', '-m', 'scripts.create_admin', ...rror while finding module specification for 'scripts.create_admin' (ModuleNotFoundError: No module named 'scripts')\n").stderr
=========================== short test summary info ============================
FAILED tests/unit/test_create_admin_script.py::test_script_creates_an_admin_in_the_database
FAILED tests/unit/test_create_admin_script.py::test_script_fails_cleanly_when_the_email_exists
========================= 2 failed, 42 passed in 2.47s =========================
```

**Commit** [`652d05d`](https://github.com/Rajat6110/event-booking-tdd-system/commit/652d05d): `test: create_admin script creates an admin (red)`

### 9c Green

`backend/scripts/create_admin.py`
```python
"""Create an admin account. Registration through the API only ever makes normal users.

Usage (from the backend folder, with your virtual environment active):

    python -m scripts.create_admin --name "Site Admin" --email admin@example.com --password "a-strong-password"
"""

import argparse
import sys

from app.auth.service import create_admin_user
from app.core.database import Base, SessionLocal, engine
from app.core.errors import AppError


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Create an admin account.")
    parser.add_argument("--name", required=True)
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    args = parser.parse_args(argv)

    Base.metadata.create_all(engine)  # works on a brand-new database too
    with SessionLocal() as db:
        try:
            admin = create_admin_user(db, args.name, args.email, args.password)
        except AppError as error:
            print(f"Error: {error.detail}", file=sys.stderr)
            return 1

    print(f"Admin created: {admin.email}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 44 items

tests/api/test_admin_guard.py ....                                       [  9%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_health.py .                                               [ 25%]
tests/api/test_login.py ...                                              [ 31%]
tests/api/test_register.py ...........                                   [ 56%]
tests/unit/test_config.py ...                                            [ 63%]
tests/unit/test_create_admin.py ..                                       [ 68%]
tests/unit/test_create_admin_script.py ..                                [ 72%]
tests/unit/test_database.py ....                                         [ 81%]
tests/unit/test_security.py ...                                          [ 88%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 44 passed in 4.18s ==============================
```

**Commit** [`5a0c69e`](https://github.com/Rajat6110/event-booking-tdd-system/commit/5a0c69e): `feat: add create_admin command (green)`

### 9c Refactor: close the database in the script test
The full run showed `ResourceWarning: unclosed database`: the script test opened an engine to check the result and never closed it. It now calls `engine.dispose()`, and the warnings are gone.

```diff
diff --git a/backend/tests/unit/test_create_admin_script.py b/backend/tests/unit/test_create_admin_script.py
index 0f75051..96645aa 100644
--- a/backend/tests/unit/test_create_admin_script.py
+++ b/backend/tests/unit/test_create_admin_script.py
@@ -36,8 +36,10 @@ def test_script_creates_an_admin_in_the_database(tmp_path):
 
     assert result.returncode == 0, result.stderr
     assert "Admin created: root@example.com" in result.stdout
-    with Session(create_db_engine(db_url)) as db:
+    engine = create_db_engine(db_url)
+    with Session(engine) as db:
         admin = db.scalar(select(User).where(User.email == "root@example.com"))
+    engine.dispose()
     assert admin.role == "admin"
 
 
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 44 items

tests/api/test_admin_guard.py ....                                       [  9%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_health.py .                                               [ 25%]
tests/api/test_login.py ...                                              [ 31%]
tests/api/test_register.py ...........                                   [ 56%]
tests/unit/test_config.py ...                                            [ 63%]
tests/unit/test_create_admin.py ..                                       [ 68%]
tests/unit/test_create_admin_script.py ..                                [ 72%]
tests/unit/test_database.py ....                                         [ 81%]
tests/unit/test_security.py ...                                          [ 88%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 44 passed in 3.89s ==============================
```

**Commit** [`7c819f5`](https://github.com/Rajat6110/event-booking-tdd-system/commit/7c819f5): `refactor: close the database engine in the create_admin script test`

## Final refactor: close database connections on shutdown
The coverage run showed 10 more `ResourceWarning: unclosed database` lines, all allocated at `app/main.py` line 16 (table creation at start-up). The server never closed its pooled connections when it stopped. The start-up hook now calls `engine.dispose()` on shutdown, which is also correct for the real server, and the warnings are gone.

```diff
diff --git a/backend/app/main.py b/backend/app/main.py
index f718286..66d12e0 100644
--- a/backend/app/main.py
+++ b/backend/app/main.py
@@ -15,6 +15,8 @@ async def lifespan(_app: FastAPI):
     # Create any missing tables when the server starts.
     Base.metadata.create_all(engine)
     yield
+    # Close pooled database connections when the server shuts down.
+    engine.dispose()
 
 
 app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
```

```
$ pytest 
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collected 44 items

tests/api/test_admin_guard.py ....                                       [  9%]
tests/api/test_current_user.py ......                                    [ 22%]
tests/api/test_health.py .                                               [ 25%]
tests/api/test_login.py ...                                              [ 31%]
tests/api/test_register.py ...........                                   [ 56%]
tests/unit/test_config.py ...                                            [ 63%]
tests/unit/test_create_admin.py ..                                       [ 68%]
tests/unit/test_create_admin_script.py ..                                [ 72%]
tests/unit/test_database.py ....                                         [ 81%]
tests/unit/test_security.py ...                                          [ 88%]
tests/unit/test_time.py ...                                              [ 95%]
tests/unit/test_user_model.py ..                                         [100%]

============================== 44 passed in 4.08s ==============================
```

**Commit** [`a5e3be3`](https://github.com/Rajat6110/event-booking-tdd-system/commit/a5e3be3): `refactor: close pooled database connections on shutdown`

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
app/core/errors.py            11      0   100%
app/core/security.py          22      0   100%
app/core/time.py              18      2    89%   28, 35
app/main.py                   19      0   100%
--------------------------------------------------------
TOTAL                        193      6    97%
============================== 44 passed in 4.38s ==============================
```

Uncovered lines, honestly explained:
- `core/database.py` 38-42 is the production `get_db`. Tests replace it with a per-test database on purpose. The `create_admin` script exercises the same `SessionLocal` in a separate process, which coverage does not measure.
- `core/time.py` 28 and 35 handle a `None` datetime (for nullable columns such as a future `cancelled_at`). I wrote these without a test driving them; a Phase 5 test on `cancelled_at` will cover them.

## Smoke test against the real server

`uvicorn` with a fresh database and a random secret, plus the `create_admin` command:

```
$ python -m scripts.create_admin --name Root --email root@example.com --password ****
Admin created: root@example.com
$ POST /api/auth/register
{"id":2,"name":"Asha","email":"asha@example.com","role":"user"}  -> 201
$ POST /api/auth/login
  token: eyJhbGciOiJIUzI1NiIs...
$ GET /api/auth/me
{"id":2,"name":"Asha","email":"asha@example.com","role":"user"}  -> 200
$ GET /api/auth/me (no token)
{"detail":"Not authenticated"}  -> 401
$ POST /api/auth/login (admin)
  role: admin
```

## Commits in this phase

```
033eff1 test: password hashing hides and verifies passwords (red)
a442d4c feat: hash and verify passwords with Argon2 (green)
d6275ea test: settings load from environment with safe defaults (red)
c40e4cb feat: load settings from environment (green)
cc1e845 refactor: make database isolation test independent of model tables
224f567 test: datetimes round-trip through SQLite as aware UTC (red)
788dd02 feat: add utc_now and a UTC-preserving datetime column (green)
cd1aef0 test: users have unique email, default role and created_at (red)
dffbe0b feat: add User model (green)
6ee5f14 test: register returns 201 without the password (red)
d481053 feat: register new users (green)
089e773 test: duplicate email on register returns 409 (red)
339defd feat: reject duplicate emails on register (green)
51c8bd4 test: invalid register input returns 422 (red)
6b9e030 feat: validate name and password on register (green)
4ce9f62 test: register ignores a requested admin role
1fcb110 test: login with correct details returns a JWT (red)
a4db9ea feat: issue a JWT on login (green)
2d436dc refactor: use a 32+ byte JWT secret in tests
55a02a4 test: wrong password and unknown email return the same 401 (red)
af766ad feat: reject wrong login details with 401 (green)
816dba5 refactor: share one lowercase email type across auth schemas
33be9d8 test: me endpoint returns the logged-in user (red)
e0fed79 feat: add get_current_user dependency and me endpoint (green)
60db54a test: missing, bad and expired tokens return 401 (red)
d23e3b9 feat: reject missing, invalid and expired tokens with 401 (green)
d8586ab test: admin guard returns 403 for normal users (red)
cd243a8 feat: add require_admin guard (green)
7a03da2 refactor: share a register_and_login fixture across API tests
2878ea7 test: create_admin_user makes an admin who passes the guard (red)
3d0594f feat: add create_admin_user service (green)
f750927 refactor: share user creation between sign-up and admin creation
652d05d test: create_admin script creates an admin (red)
5a0c69e feat: add create_admin command (green)
7c819f5 refactor: close the database engine in the create_admin script test
a5e3be3 refactor: close pooled database connections on shutdown
```
