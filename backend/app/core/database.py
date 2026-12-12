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
