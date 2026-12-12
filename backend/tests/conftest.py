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
