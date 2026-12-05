"""User SQLAlchemy ORM model."""

from datetime import datetime
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.alert import Alert
    from app.models.analysis import Analysis
    from app.models.investigation_note import InvestigationNote
    from app.models.log_entry import LogEntry
    from app.models.uploaded_file import UploadedFile


class User(Base):
    """Registered CyberTrace analyst/admin user."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    full_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), nullable=False, default="analyst")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    uploaded_files: Mapped[List["UploadedFile"]] = relationship(
        back_populates="owner", cascade="all, delete-orphan"
    )
    analyses: Mapped[List["Analysis"]] = relationship(
        back_populates="owner", cascade="all, delete-orphan"
    )
    log_entries: Mapped[List["LogEntry"]] = relationship(
        back_populates="owner", cascade="all, delete-orphan"
    )
    alerts: Mapped[List["Alert"]] = relationship(
        back_populates="owner",
        foreign_keys="Alert.user_id",
        cascade="all, delete-orphan",
    )
    reviewed_alerts: Mapped[List["Alert"]] = relationship(
        back_populates="reviewer",
        foreign_keys="Alert.reviewed_by",
    )
    investigation_notes: Mapped[List["InvestigationNote"]] = relationship(
        back_populates="author", cascade="all, delete-orphan"
    )
