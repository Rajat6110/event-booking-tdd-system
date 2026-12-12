"""Demo data for the hosted app: an admin from env vars and a set of upcoming events.

The free hosting plan wipes the SQLite file on every restart, so this runs on
each start and must be safe to run again on a database that already has data.
"""

from sqlalchemy import func, select

from app.auth.models import User
from app.core.time import utc_now
from app.events.models import Event
from scripts.seed_demo import DEMO_EVENTS, seed_demo


def count(db, model):
    return db.scalar(select(func.count()).select_from(model))


def test_fills_an_empty_database_with_an_admin_and_upcoming_events(db_session):
    seed_demo(db_session, admin_name="Demo Admin", admin_email="Admin@Demo.in", admin_password="demo-pass-123")

    admin = db_session.scalar(select(User).where(User.email == "admin@demo.in"))
    assert admin.role == "admin"
    events = db_session.scalars(select(Event)).all()
    assert len(events) == len(DEMO_EVENTS) >= 8
    assert all(event.starts_at > utc_now() for event in events)
    assert {event.category for event in events} == {"concert", "conference", "sports", "theatre"}


def test_running_again_adds_nothing(db_session):
    for _ in range(2):
        seed_demo(db_session, admin_name="Demo Admin", admin_email="admin@demo.in", admin_password="demo-pass-123")

    assert count(db_session, User) == 1
    assert count(db_session, Event) == len(DEMO_EVENTS)


def test_leaves_a_database_with_real_events_alone(db_session, make_event):
    make_event()

    seed_demo(db_session, admin_name=None, admin_email=None, admin_password=None)

    assert count(db_session, Event) == 1
    assert count(db_session, User) == 0
