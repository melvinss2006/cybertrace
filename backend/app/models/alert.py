"""Alert SQLAlchemy ORM model."""

from datetime import datetime
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.analysis import Analysis
    from app.models.detection_rule import DetectionRule
    from app.models.investigation_note import InvestigationNote
    from app.models.log_entry import LogEntry
    from app.models.user import User


class Alert(Base):
    """Persisted detection finding tied to an analysis and original log line."""

    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    analysis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("analyses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    log_entry_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("log_entries.id", ondelete="SET NULL"), nullable=True, index=True
    )
    rule_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("detection_rules.id", ondelete="SET NULL"), nullable=True, index=True
    )
    rule_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    confidence: Mapped[str] = mapped_column(String(20), nullable=False, default="suspicious")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="open", index=True)
    source_ip: Mapped[Optional[str]] = mapped_column(String(45), nullable=True, index=True)
    matched_line: Mapped[str] = mapped_column(Text, nullable=False)
    line_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    reviewed_by: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    owner: Mapped["User"] = relationship(
        back_populates="alerts", foreign_keys=[user_id]
    )
    reviewer: Mapped[Optional["User"]] = relationship(
        back_populates="reviewed_alerts", foreign_keys=[reviewed_by]
    )
    analysis: Mapped["Analysis"] = relationship(back_populates="alerts")
    log_entry: Mapped[Optional["LogEntry"]] = relationship(back_populates="alerts")
    rule: Mapped[Optional["DetectionRule"]] = relationship(back_populates="alerts")
    notes: Mapped[List["InvestigationNote"]] = relationship(
        back_populates="alert", cascade="all, delete-orphan"
    )
