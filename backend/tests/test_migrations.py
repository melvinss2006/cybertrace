"""Alembic schema migration verification tests."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

EXPECTED_TABLES = {
    "users",
    "uploaded_files",
    "analyses",
    "log_entries",
    "detection_rules",
    "alerts",
    "investigation_notes",
}


def test_alembic_upgrade_and_downgrade_clean_database(tmp_path: Path) -> None:
    db_file = tmp_path / "migration_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    backend_dir = Path(__file__).resolve().parent.parent
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)

    command.upgrade(alembic_cfg, "head")

    engine = create_engine(db_url)
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert EXPECTED_TABLES.issubset(tables)
        assert "alembic_version" in tables
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "base")

    engine = create_engine(db_url)
    try:
        inspector = inspect(engine)
        tables_after_downgrade = set(inspector.get_table_names())
        assert EXPECTED_TABLES.isdisjoint(tables_after_downgrade)
    finally:
        engine.dispose()
