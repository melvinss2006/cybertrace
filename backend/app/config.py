"""Environment-driven application configuration."""

from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "CyberTrace API"
    app_version: str = "0.1.0"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    database_url: str = (
        "postgresql+psycopg://cybertrace:cybertrace_local_dev_password@localhost:5432/cybertrace_db"
    )

    jwt_secret_key: str = "dev-only-insecure-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    upload_dir: str = "./uploads"
    max_upload_size_bytes: int = 50 * 1024 * 1024  # 50 MiB
    allowed_upload_extensions: str = ".txt,.log,.csv"

    # Detection engine thresholds
    repeated_failure_threshold: int = 3
    brute_force_threshold: int = 5
    failure_window_seconds: int = 300

    # TOC Automata constraints
    automata_max_input_length: int = 256

    # Rate limiting
    rate_limit_enabled: bool = True
    auth_rate_limit_requests: int = 30
    auth_rate_limit_window_seconds: int = 60

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_driver(cls, value: str) -> str:
        """Ensure standard postgresql:// URLs use the installed psycopg v3 driver."""
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return value.replace("postgres://", "postgresql+psycopg://", 1)
            if value.startswith("postgresql://") and "+" not in value.split("://", 1)[0]:
                return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @property
    def cors_origin_list(self) -> List[str]:
        """Return parsed list of allowed CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_extension_list(self) -> List[str]:
        """Return normalized lowercase list of allowed upload extensions."""
        return [
            ext.strip().lower() if ext.strip().startswith(".") else f".{ext.strip().lower()}"
            for ext in self.allowed_upload_extensions.split(",")
            if ext.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    settings = Settings()
    if settings.environment.lower() == "production" and (
        not settings.jwt_secret_key or "dev-only" in settings.jwt_secret_key
    ):
        raise ValueError("JWT_SECRET_KEY must be set to a secure secret in production.")
    return settings
