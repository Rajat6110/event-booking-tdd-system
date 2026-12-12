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
