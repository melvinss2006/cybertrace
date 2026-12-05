"""Alert querying, review status updates, and investigation notes logic."""

from datetime import date as DateType
from datetime import datetime, time, timedelta, timezone
from typing import Optional

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.alert import Alert
from app.models.investigation_note import InvestigationNote
from app.models.user import User
from app.schemas.alerts_dashboard import (
    AlertResponse,
    AlertUpdateRequest,
    InvestigationNoteCreateRequest,
    InvestigationNoteResponse,
    PaginatedAlertsResponse,
)
from app.services.upload_service import serialize_log_entry
from app.utils.errors import AppError


def serialize_note(note: InvestigationNote) -> InvestigationNoteResponse:
    """Serialize InvestigationNote ORM object with frontend-compatible fields."""
    author_name = note.author.username if note.author is not None else None
    return InvestigationNoteResponse(
        id=note.id,
        alert_id=note.alert_id,
        user_id=note.user_id,
        content=note.content,
        note=note.content,
        author=author_name,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


def serialize_alert(
    alert: Alert,
    include_notes: bool = False,
    include_log_detail: bool = False,
) -> AlertResponse:
    """Serialize Alert ORM object matching both backend and frontend contracts."""
    ts = (
        alert.log_entry.parsed_timestamp
        if alert.log_entry is not None and alert.log_entry.parsed_timestamp is not None
        else alert.created_at
    )
    notes_list = (
        [serialize_note(n) for n in sorted(alert.notes, key=lambda n: (n.created_at, n.id))]
        if include_notes
        else []
    )
    log_detail = (
        serialize_log_entry(alert.log_entry)
        if include_log_detail and alert.log_entry is not None
        else None
    )
    return AlertResponse(
        id=alert.id,
        analysis_id=alert.analysis_id,
        log_entry_id=alert.log_entry_id,
        rule_id=alert.rule_code,
        rule_name=alert.title,
        rule_code=alert.rule_code,
        title=alert.title,
        category=alert.category,
        severity=alert.severity,
        confidence=alert.confidence,
        status=alert.status,
        source_ip=alert.source_ip,
        log_entry=alert.matched_line,
        matched_line=alert.matched_line,
        line_number=alert.line_number,
        explanation=alert.explanation,
        timestamp=ts,
        reviewed_by=alert.reviewed_by,
        reviewed_at=alert.reviewed_at,
        created_at=alert.created_at,
        updated_at=alert.updated_at,
        notes=notes_list,
        log_entry_detail=log_detail,
    )


def get_owned_alert(db: Session, current_user: User, alert_id: int) -> Alert:
    """Retrieve an Alert strictly owned by current_user or raise 404."""
    alert = (
        db.execute(
            select(Alert)
            .options(
                joinedload(Alert.log_entry),
                joinedload(Alert.notes).joinedload(InvestigationNote.author),
            )
            .where(Alert.id == alert_id, Alert.user_id == current_user.id)
        )
        .unique()
        .scalar_one_or_none()
    )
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
    date_str: Optional[str] = None,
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
    if date_str:
        try:
            day = DateType.fromisoformat(date_str.strip())
            start_dt = datetime.combine(day, time.min, tzinfo=timezone.utc)
            end_dt = start_dt + timedelta(days=1)
            conditions.append(Alert.created_at >= start_dt)
            conditions.append(Alert.created_at < end_dt)
        except ValueError:
            pass
    if q:
        pattern = f"%{q.strip()}%"
        conditions.append(
            or_(
                Alert.title.ilike(pattern),
                Alert.rule_code.ilike(pattern),
                Alert.matched_line.ilike(pattern),
                Alert.explanation.ilike(pattern),
                Alert.source_ip.ilike(pattern),
            )
        )

    total = db.execute(select(func.count(Alert.id)).where(*conditions)).scalar_one() or 0
    rows = (
        db.execute(
            select(Alert)
            .options(joinedload(Alert.log_entry))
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
        items=[serialize_alert(row) for row in rows],
    )


def get_alert_detail(
    db: Session, current_user: User, alert_id: int
) -> AlertResponse:
    """Return full alert details including linked log entry and notes."""
    alert = get_owned_alert(db, current_user, alert_id)
    return serialize_alert(alert, include_notes=True, include_log_detail=True)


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
    return serialize_alert(alert, include_notes=True)


def list_alert_notes(
    db: Session, current_user: User, alert_id: int
) -> list[InvestigationNoteResponse]:
    """Return ordered investigation notes for an owned alert."""
    alert = get_owned_alert(db, current_user, alert_id)
    notes_sorted = sorted(alert.notes, key=lambda n: (n.created_at, n.id))
    return [serialize_note(n) for n in notes_sorted]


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
        content=payload.resolved_text,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    note.author = current_user
    return serialize_note(note)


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
