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
