"""Shared pytest fixtures. pytest loads this file automatically."""

import os

# Test settings must be in place before the app is imported, because the app
# reads its settings at import time. The in-memory URL keeps tests from
# creating a real tickets.db; every test then gets its own file database below.
os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-at-least-32-bytes-long"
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


@pytest.fixture
def register_and_login(client):
    """Returns a helper that signs up a user, logs in, and gives back the login
    response plus ready-to-use Authorization headers."""

    def _register_and_login(email="asha@example.com", password="s3cret-pass", name="Asha"):
        client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
        login = client.post("/api/auth/login", json={"email": email, "password": password}).json()
        login["headers"] = {"Authorization": f"Bearer {login['access_token']}"}
        return login

    return _register_and_login


@pytest.fixture
def admin_headers(client, db_session):
    """Authorization headers for an admin made the only allowed way: create_admin_user."""
    from app.auth.service import create_admin_user

    create_admin_user(db_session, name="Root", email="root@example.com", password="adm1n-pass")
    login = client.post(
        "/api/auth/login", json={"email": "root@example.com", "password": "adm1n-pass"}
    ).json()
    return {"Authorization": f"Bearer {login['access_token']}"}


@pytest.fixture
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


@pytest.fixture
def book(client):
    """Returns a helper that books tickets through the API and returns the response."""

    def _book(headers, event_id, tickets=1):
        return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)

    return _book
