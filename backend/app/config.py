"""Application settings, read from environment variables / ``backend/.env``."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    database_url: str = "sqlite:///./survey.db"
    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    admin_username: str = "admin@survey.app"
    admin_password: str = "admin123"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    cors_origins: str = "http://localhost:5173"
    google_client_id: str = ""
    workspace_name: str = "NABARD Field Pilot"
    workspace_region: str = "Odisha"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """FastAPI dependency. Tests override it via ``app.dependency_overrides``."""
    return Settings()
