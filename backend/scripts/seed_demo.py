"""Demo data for the hosted app: an admin account and a set of upcoming events.

The free hosting plan wipes the SQLite file on every restart, so the start
command runs this each time. It is safe to run again: the admin is only
created if missing, and events are only added to a database that has none.

Usage (from the backend folder):

    ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=... python -m scripts.seed_demo
"""

import os
import sys
from datetime import timedelta, timezone
from decimal import Decimal

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.service import create_admin_user
from app.core.database import Base, SessionLocal, engine
from app.core.time import utc_now
from app.events.models import Event

IST = timezone(timedelta(hours=5, minutes=30))

# code, name, venue, category, days from today, local start hour (IST), price, seats
DEMO_EVENTS = [
    ("RAGAS27", "Midnight Ragas Live", "Phoenix Arena, Bengaluru", "concert", 4, 20, "1499.00", 240),
    ("INDIE27", "Lowkey Sundays: Indie Night", "Hard Rock Cafe, Mumbai", "concert", 9, 19, "899.00", 8),
    ("SUFI27", "Sufi Under the Stars", "Qutub Lawns, New Delhi", "concert", 15, 19, "2499.00", 500),
    ("DEVSUM27", "DevSummit India 2027", "Jio World Centre, Mumbai", "conference", 21, 9, "4999.00", 1200),
    ("PRODCON", "Product Craft Conference", "Taj Yeshwantpur, Bengaluru", "conference", 30, 10, "3500.00", 300),
    ("AIHYD", "Applied AI Day", "HITEX, Hyderabad", "conference", 12, 9, "0.00", 400),
    ("IPLMI27", "Mumbai Mavericks vs Chennai Chargers", "Wankhede Stadium, Mumbai", "sports", 6, 19, "1200.00", 0),
    ("KBDPUN", "Pro Kabaddi: Pune Paltans Home Game", "Shree Shiv Chhatrapati Complex, Pune", "sports", 18, 20, "450.00", 950),
    ("HMMBLR", "Bengaluru Half Marathon", "Kanteerava Stadium, Bengaluru", "sports", 40, 5, "1800.00", 15),
    ("TUGHLAQ", "Tughlaq: A Play in Two Acts", "Prithvi Theatre, Mumbai", "theatre", 7, 19, "650.00", 120),
    ("MAHAB27", "Mahabharata Retold", "Ranga Shankara, Bengaluru", "theatre", 25, 18, "750.00", 180),
    ("COMEDY27", "The Kolkata Comedy Hour", "Kala Mandir, Kolkata", "theatre", 11, 20, "599.00", 60),
]


def seed_demo(db: Session, admin_name: str | None, admin_email: str | None, admin_password: str | None) -> None:
    if admin_email and admin_password:
        email = admin_email.strip().lower()
        if not db.scalar(select(exists().where(User.email == email))):
            create_admin_user(db, admin_name or "Demo Admin", email, admin_password)

    if db.scalar(select(exists().select_from(Event))):
        return
    today = utc_now().astimezone(IST).replace(minute=0, second=0, microsecond=0)
    for code, name, venue, category, days, hour, price, seats in DEMO_EVENTS:
        db.add(
            Event(
                event_code=code,
                name=name,
                venue=venue,
                category=category,
                starts_at=(today + timedelta(days=days)).replace(hour=hour),
                ticket_price=Decimal(price),
                seats_available=seats,
            )
        )
    db.commit()


def main() -> int:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_demo(db, os.getenv("ADMIN_NAME"), os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD"))
    print("Demo data ready")
    return 0


if __name__ == "__main__":
    sys.exit(main())
