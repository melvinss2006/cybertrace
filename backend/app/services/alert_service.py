"""Alert querying, review status updates, and investigation notes logic."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.alert import Alert
from app.models.investigation_note import InvestigationNote
from app.models.user import User
from app.schemas.alerts_dashboard import (
    AlertDetailResponse,
    AlertResponse,
    AlertUpdateRequest,
    InvestigationNoteCreateRequest,
    InvestigationNoteResponse,
    PaginatedAlertsResponse,
)
from app.schemas.analysis import LogEntryResponse
from app.utils.errors import AppError


def get_owned_alert(db: Session, current_user: User, alert_id: int) -> Alert:
    """Retrieve an Alert strictly owned by current_user or raise 404."""
    alert = db.execute(
        select(Alert)
        .options(joinedload(Alert.log_entry), joinedload(Alert.notes))
        .where(Alert.id == alert_id, Alert.user_id == current_user.id)
    ).unique().scalar_one_or_none()
    if alert is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="alert_not_found",
            message="Alert not found.",
        )
    return alert


def list_user_alerts(
    db: Session,
    current_user: User,
    analysis_id: Optional[int] = None,
    severity: Optional[str] = None,
    category: Optional[str] = None,
    status_filter: Optional[str] = None,
    source_ip: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 25,
    offset: int = 0,
) -> PaginatedAlertsResponse:
    """List and filter persisted alerts owned by the authenticated user."""
    conditions = [Alert.user_id == current_user.id]
    if analysis_id is not None:
        conditions.append(Alert.analysis_id == analysis_id)
    if severity:
        conditions.append(Alert.severity == severity.strip().lower())
    if category:
        conditions.append(Alert.category == category.strip().lower())
    if status_filter:
        conditions.append(Alert.status == status_filter.strip().lower())
    if source_ip:
        conditions.append(Alert.source_ip == source_ip.strip())
    if q:
        pattern = f"%{q.strip()}%"
        conditions.append(
            or_(
                Alert.title.ilike(pattern),
                Alert.rule_code.ilike(pattern),
                Alert.matched_line.ilike(pattern),
                Alert.explanation.ilike(pattern),
            )
        )

    total = db.execute(select(func.count(Alert.id)).where(*conditions)).scalar_one() or 0
    rows = (
        db.execute(
            select(Alert)
            .where(*conditions)
            .order_by(Alert.created_at.desc(), Alert.id.desc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )

    return PaginatedAlertsResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=[AlertResponse.model_validate(row) for row in rows],
    )


def get_alert_detail(
    db: Session, current_user: User, alert_id: int
) -> AlertDetailResponse:
    """Return full alert details including linked log entry and notes."""
    alert = get_owned_alert(db, current_user, alert_id)
    notes_sorted = sorted(alert.notes, key=lambda n: (n.created_at, n.id))
    log_dto = (
        LogEntryResponse.model_validate(alert.log_entry) if alert.log_entry is not None else None
    )
    if log_dto is not None:
        log_dto.alert_ids = [alert.id]
    return AlertDetailResponse(
        alert=AlertResponse.model_validate(alert),
        log_entry=log_dto,
        notes=[InvestigationNoteResponse.model_validate(n) for n in notes_sorted],
    )


def update_alert_status(
    db: Session,
    current_user: User,
    alert_id: int,
    payload: AlertUpdateRequest,
) -> AlertResponse:
    """Update review status and reviewer metadata on an owned alert."""
    alert = get_owned_alert(db, current_user, alert_id)
    alert.status = payload.status
    alert.reviewed_by = current_user.id
    alert.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(alert)
    return AlertResponse.model_validate(alert)


def list_alert_notes(
    db: Session, current_user: User, alert_id: int
) -> list[InvestigationNoteResponse]:
    """Return ordered investigation notes for an owned alert."""
    alert = get_owned_alert(db, current_user, alert_id)
    notes_sorted = sorted(alert.notes, key=lambda n: (n.created_at, n.id))
    return [InvestigationNoteResponse.model_validate(n) for n in notes_sorted]


def create_investigation_note(
    db: Session,
    current_user: User,
    alert_id: int,
    payload: InvestigationNoteCreateRequest,
) -> InvestigationNoteResponse:
    """Create a persisted investigation note attached to an owned alert."""
    alert = get_owned_alert(db, current_user, alert_id)
    note = InvestigationNote(
        user_id=current_user.id,
        alert_id=alert.id,
        content=payload.content.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return InvestigationNoteResponse.model_validate(note)


def delete_investigation_note(
    db: Session,
    current_user: User,
    alert_id: int,
    note_id: int,
) -> None:
    """Delete an investigation note owned by the current user."""
    get_owned_alert(db, current_user, alert_id)
    note = db.execute(
        select(InvestigationNote).where(
            InvestigationNote.id == note_id,
            InvestigationNote.alert_id == alert_id,
            InvestigationNote.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    if note is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="note_not_found",
            message="Investigation note not found.",
        )
    db.delete(note)
    db.commit()
