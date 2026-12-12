"""Settings come from environment variables (or a .env file), with safe defaults."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_settings_read_values_from_the_environment(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./other.db")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret")
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15")

    settings = Settings(_env_file=None)

    assert settings.database_url == "sqlite:///./other.db"
    assert settings.jwt_secret_key == "test-secret"
    assert settings.access_token_expire_minutes == 15


def test_settings_have_defaults_for_everything_except_the_secret(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("ACCESS_TOKEN_EXPIRE_MINUTES", raising=False)
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret")

    settings = Settings(_env_file=None)

    assert settings.database_url == "sqlite:///./tickets.db"
    assert settings.jwt_algorithm == "HS256"
    assert settings.access_token_expire_minutes == 60


def test_missing_secret_key_is_an_error(monkeypatch):
    # A default secret would let anyone forge tokens, so there is none.
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)

    with pytest.raises(ValidationError):
        Settings(_env_file=None)
