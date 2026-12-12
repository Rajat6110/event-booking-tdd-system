"""Shared pytest fixtures. pytest loads this file automatically."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, create_db_engine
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
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()
