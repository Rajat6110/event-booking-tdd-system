# Phase 0 log: setup

Every step below is a separate commit on `main`, in order. Terminal output is copied from the real runs.

## Git identity check

```
file:.git/config	Rajat6110
file:.git/config	[email redacted]
file:.git/config	false
```

## 1. `chore: initialize repository` ([6255855](https://github.com/Rajat6110/event-booking-tdd-system/commit/6255855))

README stub, `.gitignore`, empty `prompts/`.

## 2. `chore: add backend dependencies and pytest config` ([aa539f7](https://github.com/Rajat6110/event-booking-tdd-system/commit/aa539f7))

```
# Web framework and server
fastapi==0.168.0
uvicorn==0.56.0

# Database and settings
sqlalchemy==2.1.10
pydantic-settings==2.16.4

# Testing
pytest==9.2.0
httpx==0.29.0   # swapped for httpx2 in step 5
pytest-cov==7.1.0
```

## 3. RED: `test: health endpoint returns ok (red)` ([568a5ab](https://github.com/Rajat6110/event-booking-tdd-system/commit/568a5ab))

```python
"""The health endpoint proves the app starts and the test setup works."""

from fastapi.testclient import TestClient

from app.main import app


def test_health_endpoint_returns_ok():
    client = TestClient(app)

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
```

Failing run (fails because `app` does not exist yet):

```
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0 -- backend/.venv/bin/python3
cachedir: .pytest_cache
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collecting ... collected 0 items / 1 error

==================================== ERRORS ====================================
__________________ ERROR collecting tests/api/test_health.py ___________________
ImportError while importing test module 'backend/tests/api/test_health.py'.
Hint: make sure your test modules/packages have valid Python names.
Traceback:
/usr/local/lib/python3.13/importlib/__init__.py:88: in import_module
    return _bootstrap._gcd_import(name[level:], package, level)
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
tests/api/test_health.py:5: in <module>
    from app.main import app
E   ModuleNotFoundError: No module named 'app'
=============================== warnings summary ===============================
.venv/lib/python3.13/site-packages/fastapi/testclient.py:1
  backend/.venv/lib/python3.13/site-packages/fastapi/testclient.py:1: StarletteDeprecationWarning: Using `httpx` with `starlette.testclient` is deprecated; install `httpx2` instead.
    from starlette.testclient import TestClient as TestClient  # noqa

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
=========================== short test summary info ============================
ERROR tests/api/test_health.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
========================= 1 warning, 1 error in 0.86s ==========================
```

## 4. GREEN: `feat: add health endpoint (green)` ([1f65f11](https://github.com/Rajat6110/event-booking-tdd-system/commit/1f65f11))

```python
"""Creates the FastAPI application."""

from fastapi import FastAPI

app = FastAPI(title="Event Ticket Booking API")


@app.get("/api/health")
def health():
    return {"status": "ok"}
```

```
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0 -- backend/.venv/bin/python3
cachedir: .pytest_cache
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collecting ... collected 1 item

tests/api/test_health.py::test_health_endpoint_returns_ok PASSED         [100%]

=============================== warnings summary ===============================
.venv/lib/python3.13/site-packages/fastapi/testclient.py:1
  backend/.venv/lib/python3.13/site-packages/fastapi/testclient.py:1: StarletteDeprecationWarning: Using `httpx` with `starlette.testclient` is deprecated; install `httpx2` instead.
    from starlette.testclient import TestClient as TestClient  # noqa

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
========================= 1 passed, 1 warning in 0.29s =========================
```

## 5. `chore: switch test client dependency from httpx to httpx2` ([ba1de14](https://github.com/Rajat6110/event-booking-tdd-system/commit/ba1de14))

The green run warned that Starlette's TestClient now wants `httpx2`. Swapping the package removed the warning; the test still passes.

## 6. REFACTOR: `refactor: share test client through conftest fixture` ([e48d936](https://github.com/Rajat6110/event-booking-tdd-system/commit/e48d936))

```python
"""Shared pytest fixtures. pytest loads this file automatically."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    """An HTTP client that calls the app directly, without a real server."""
    with TestClient(app) as test_client:
        yield test_client

"""The health endpoint proves the app starts and the test setup works."""


def test_health_endpoint_returns_ok(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
```

## 7. RED: `test: each test gets an isolated database (red)` ([7dc3b54](https://github.com/Rajat6110/event-booking-tdd-system/commit/7dc3b54))

```python
"""Every test must get its own working, empty database with foreign keys on."""

from sqlalchemy import inspect, text


def test_db_session_can_run_a_query(db_session):
    assert db_session.execute(text("SELECT 1")).scalar() == 1


def test_foreign_keys_are_enforced(db_session):
    # SQLite ignores foreign keys unless this pragma is switched on per connection.
    assert db_session.execute(text("PRAGMA foreign_keys")).scalar() == 1


def _assert_database_starts_empty_then_write_to_it(db_session):
    assert inspect(db_session.get_bind()).get_table_names() == []
    db_session.execute(text("CREATE TABLE scratch (id INTEGER PRIMARY KEY)"))
    db_session.execute(text("INSERT INTO scratch (id) VALUES (1)"))
    db_session.commit()


# Both tests write to the database. If the database were shared, whichever
# runs second would find the table already there and fail.
def test_database_is_isolated_first(db_session):
    _assert_database_starts_empty_then_write_to_it(db_session)


def test_database_is_isolated_second(db_session):
    _assert_database_starts_empty_then_write_to_it(db_session)
```

Failing run:

```
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0 -- backend/.venv/bin/python3
cachedir: .pytest_cache
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collecting ... collected 5 items

tests/api/test_health.py::test_health_endpoint_returns_ok PASSED         [ 20%]
tests/unit/test_database.py::test_db_session_can_run_a_query ERROR       [ 40%]
tests/unit/test_database.py::test_foreign_keys_are_enforced ERROR        [ 60%]
tests/unit/test_database.py::test_database_is_isolated_first ERROR       [ 80%]
tests/unit/test_database.py::test_database_is_isolated_second ERROR      [100%]

==================================== ERRORS ====================================
______________ ERROR at setup of test_db_session_can_run_a_query _______________
file backend/tests/unit/test_database.py, line 6
  def test_db_session_can_run_a_query(db_session):
E       fixture 'db_session' not found

backend/tests/unit/test_database.py:6
_______________ ERROR at setup of test_foreign_keys_are_enforced _______________
file backend/tests/unit/test_database.py, line 10
  def test_foreign_keys_are_enforced(db_session):
E       fixture 'db_session' not found

backend/tests/unit/test_database.py:10
______________ ERROR at setup of test_database_is_isolated_first _______________
file backend/tests/unit/test_database.py, line 24
  def test_database_is_isolated_first(db_session):
E       fixture 'db_session' not found

backend/tests/unit/test_database.py:24
______________ ERROR at setup of test_database_is_isolated_second ______________
file backend/tests/unit/test_database.py, line 28
  def test_database_is_isolated_second(db_session):
E       fixture 'db_session' not found

backend/tests/unit/test_database.py:28
=========================== short test summary info ============================
ERROR tests/unit/test_database.py::test_db_session_can_run_a_query
ERROR tests/unit/test_database.py::test_foreign_keys_are_enforced
ERROR tests/unit/test_database.py::test_database_is_isolated_first
ERROR tests/unit/test_database.py::test_database_is_isolated_second
========================= 1 passed, 4 errors in 0.54s ==========================
```

## 8. GREEN: `feat: add database engine and isolated test database (green)` ([9a7c071](https://github.com/Rajat6110/event-booking-tdd-system/commit/9a7c071))

```python
"""Database connection helpers shared by the whole backend."""

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase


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

"""Shared pytest fixtures. pytest loads this file automatically."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.core.database import create_db_engine
from app.main import app


@pytest.fixture
def client():
    """An HTTP client that calls the app directly, without a real server."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db_session(tmp_path):
    """A session on a brand-new SQLite file that is thrown away after the test.

    A real file (not an in-memory database) behaves like production SQLite,
    including when several connections use it at once.
    """
    engine = create_db_engine(f"sqlite:///{tmp_path / 'test.db'}")
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()
```

```
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0 -- backend/.venv/bin/python3
cachedir: .pytest_cache
rootdir: backend
configfile: pytest.ini
testpaths: tests
plugins: anyio-4.16.0, cov-7.1.0
collecting ... collected 5 items

tests/api/test_health.py::test_health_endpoint_returns_ok PASSED         [ 20%]
tests/unit/test_database.py::test_db_session_can_run_a_query PASSED      [ 40%]
tests/unit/test_database.py::test_foreign_keys_are_enforced PASSED       [ 60%]
tests/unit/test_database.py::test_database_is_isolated_first PASSED      [ 80%]
tests/unit/test_database.py::test_database_is_isolated_second PASSED     [100%]

============================== 5 passed in 0.07s ===============================
```

Extra check (not committed): switching the pragma to OFF makes `test_foreign_keys_are_enforced` fail, so the test really guards it.

## Final run with coverage

```
tests/unit/test_database.py::test_database_is_isolated_second PASSED     [100%]

================================ tests coverage ================================
_______________ coverage: platform linux, python 3.13.18-final-0 _______________

Name                   Stmts   Miss  Cover   Missing
----------------------------------------------------
app/__init__.py            0      0   100%
app/core/__init__.py       0      0   100%
app/core/database.py      11      0   100%
app/main.py                5      0   100%
----------------------------------------------------
TOTAL                     16      0   100%
============================== 5 passed in 0.08s ===============================
```
