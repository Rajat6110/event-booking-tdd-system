"""Every test must get its own working, empty database with foreign keys on."""

from sqlalchemy import inspect, text


def test_db_session_can_run_a_query(db_session):
    assert db_session.execute(text("SELECT 1")).scalar() == 1


def test_foreign_keys_are_enforced(db_session):
    # SQLite ignores foreign keys unless this pragma is switched on per connection.
    assert db_session.execute(text("PRAGMA foreign_keys")).scalar() == 1


def _assert_database_starts_empty_then_write_to_it(db_session):
    # Only look for our scratch table, so model tables created by the
    # fixture do not affect this check.
    assert "scratch" not in inspect(db_session.get_bind()).get_table_names()
    db_session.execute(text("CREATE TABLE scratch (id INTEGER PRIMARY KEY)"))
    db_session.execute(text("INSERT INTO scratch (id) VALUES (1)"))
    db_session.commit()


# Both tests write to the database. If the database were shared, whichever
# runs second would find the table already there and fail.
def test_database_is_isolated_first(db_session):
    _assert_database_starts_empty_then_write_to_it(db_session)


def test_database_is_isolated_second(db_session):
    _assert_database_starts_empty_then_write_to_it(db_session)
