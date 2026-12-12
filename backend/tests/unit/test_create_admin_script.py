"""scripts/create_admin.py is the command you run to make the first admin.

It is run here exactly as you would run it, in a separate process, against a
throwaway database file.
"""

import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.core.database import create_db_engine

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _run_script(db_url, *args):
    env = {**os.environ, "DATABASE_URL": db_url}
    return subprocess.run(
        [sys.executable, "-m", "scripts.create_admin", *args],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
    )


def test_script_creates_an_admin_in_the_database(tmp_path):
    db_url = f"sqlite:///{tmp_path / 'admin.db'}"

    result = _run_script(db_url, "--name", "Root", "--email", "root@example.com", "--password", "adm1n-pass")

    assert result.returncode == 0, result.stderr
    assert "Admin created: root@example.com" in result.stdout
    engine = create_db_engine(db_url)
    with Session(engine) as db:
        admin = db.scalar(select(User).where(User.email == "root@example.com"))
    engine.dispose()
    assert admin.role == "admin"


def test_script_fails_cleanly_when_the_email_exists(tmp_path):
    db_url = f"sqlite:///{tmp_path / 'admin.db'}"
    args = ("--name", "Root", "--email", "root@example.com", "--password", "adm1n-pass")
    _run_script(db_url, *args)

    result = _run_script(db_url, *args)

    assert result.returncode == 1
    assert "Email is already registered" in result.stderr
