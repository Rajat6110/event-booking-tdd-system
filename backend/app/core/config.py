"""Application settings, read from environment variables or a .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "sqlite:///./tickets.db"
    jwt_secret_key: str  # required: no default on purpose
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    # Path to the built frontend (frontend/dist). When set, the API also serves
    # the React app, so one service hosts both (used for deployment).
    frontend_dist: str | None = None


settings = Settings()
