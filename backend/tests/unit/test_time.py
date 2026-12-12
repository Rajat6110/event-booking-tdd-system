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
