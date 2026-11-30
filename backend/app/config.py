"""Configuration loader for Rapper backend."""

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    """Runtime settings sourced from environment variables with safe local defaults."""

    host: str
    port: int
    db_path: Path
    schema_path: Path
    cors_origin: str


def load_settings() -> Settings:
    """Build immutable Settings instance from environment."""
    raw_db = os.environ.get("RAPPER_DB_PATH", str(BASE_DIR / "data" / "rapper.db"))
    return Settings(
        host=os.environ.get("RAPPER_HOST", "127.0.0.1"),
        port=int(os.environ.get("RAPPER_PORT", "8787")),
        db_path=Path(raw_db),
        schema_path=BASE_DIR / "db" / "schema.sql",
        cors_origin=os.environ.get("RAPPER_CORS_ORIGIN", "*"),
    )
