from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from backend.config import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
    future=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from sqlalchemy import inspect, text
    from backend import models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    # Lightweight idempotent migrations for existing SQLite/Postgres databases
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    with engine.begin() as conn:
        if "users" in tables:
            cols = {c["name"] for c in insp.get_columns("users")}
            if "medical_designation" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN medical_designation VARCHAR(120)"))
            if "organization" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN organization VARCHAR(160)"))
            if "is_demo" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT FALSE"))
        for tbl in ("patients", "mri_scans", "scan_comparisons"):
            if tbl in tables:
                cols = {c["name"] for c in insp.get_columns(tbl)}
                if "is_demo" not in cols:
                    conn.execute(text(f"ALTER TABLE {tbl} ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT FALSE"))
