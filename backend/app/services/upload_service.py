"""File upload validation, safe storage, analysis execution, and log queries."""

import hashlib
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4

from fastapi import UploadFile as FastAPIUploadFile
from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.detection_rules.engine import run_detection_on_entries
from app.models.alert import Alert
from app.models.analysis import Analysis
from app.models.log_entry import LogEntry
from app.models.uploaded_file import UploadedFile
from app.models.user import User
from app.schemas.analysis import (
    AnalysisDetailResponse,
    AnalysisResponse,
    LogEntryResponse,
    PaginatedAnalysesResponse,
    PaginatedLogEntriesResponse,
    UploadAnalysisResponse,
    UploadedFileResponse,
)
from app.services.parser_service import parse_log_content
from app.utils.errors import AppError


def _sanitize_original_filename(filename: Optional[str]) -> str:
    """Strip any directory components from a client-supplied filename."""
    if not filename:
        return "upload.log"
    # Guard against both Windows and POSIX path separators
    cleaned = filename.replace("\\", "/").split("/")[-1].strip()
    return cleaned[:255] or "upload.log"


def _resolve_safe_storage_path(upload_root: Path, stored_filename: str) -> Path:
    """Ensure the generated file path resides strictly inside upload_root."""
    upload_root.mkdir(parents=True, exist_ok=True)
    root_resolved = upload_root.resolve()
    target = (root_resolved / stored_filename).resolve()
    if target.parent != root_resolved:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="invalid_storage_path",
            message="Resolved upload path is outside the allowed storage directory.",
        )
    return target


async def process_uploaded_file(
    db: Session,
    current_user: User,
    upload: FastAPIUploadFile,
    is_demo_sample: bool = False,
) -> UploadAnalysisResponse:
    """Validate, store, parse, and analyze an uploaded log file."""
    settings = get_settings()
    original_filename = _sanitize_original_filename(upload.filename)
    extension = Path(original_filename).suffix.lower()

    if extension not in settings.allowed_extension_list:
        allowed_display = ", ".join(settings.allowed_extension_list)
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="invalid_file_type",
            message=f"Unsupported file type '{extension or 'none'}'. Allowed: {allowed_display}.",
        )

    # Read up to max_upload_size_bytes + 1 to detect oversized files cleanly
    raw_bytes = await upload.read(settings.max_upload_size_bytes + 1)
    if len(raw_bytes) == 0:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="empty_file",
            message="Uploaded file is empty.",
        )
    if len(raw_bytes) > settings.max_upload_size_bytes:
        raise AppError(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            code="file_too_large",
            message=f"File exceeds maximum allowed size of {settings.max_upload_size_bytes} bytes.",
        )
    if b"\x00" in raw_bytes:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="invalid_file_content",
            message="Binary files are not supported. Upload plain-text .txt, .log, or .csv files.",
        )

    try:
        text_content = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="invalid_file_encoding",
            message="File must be valid UTF-8 text.",
        ) from exc

    if not text_content.strip():
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="empty_file",
            message="Uploaded file contains no non-empty log lines.",
        )

    stored_filename = f"{uuid4().hex}{extension}"
    storage_path = _resolve_safe_storage_path(Path(settings.upload_dir), stored_filename)
    storage_path.write_bytes(raw_bytes)
    content_hash = hashlib.sha256(raw_bytes).hexdigest()

    uploaded_record = UploadedFile(
        user_id=current_user.id,
        original_filename=original_filename,
        stored_filename=stored_filename,
        storage_path=str(storage_path),
        file_extension=extension,
        file_size_bytes=len(raw_bytes),
        content_hash=content_hash,
        is_demo_sample=is_demo_sample,
    )
    db.add(uploaded_record)
    db.flush()

    analysis = Analysis(
        user_id=current_user.id,
        uploaded_file_id=uploaded_record.id,
        status="processing",
        started_at=datetime.now(timezone.utc),
    )
    db.add(analysis)
    db.flush()

    try:
        total_lines, parsed_items = parse_log_content(text_content, extension)
        if not parsed_items:
            raise AppError(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="empty_file",
                message="Uploaded file contains no parseable log entries.",
            )

        log_entry_rows: list[LogEntry] = []
        for item in parsed_items:
            entry = LogEntry(
                user_id=current_user.id,
                analysis_id=analysis.id,
                line_number=item.line_number,
                raw_line=item.raw_line,
                parsed_timestamp=item.parsed_timestamp,
                source_ip=item.source_ip,
                username=item.username,
                event_type=item.event_type,
                http_method=item.http_method,
                request_path=item.request_path,
                status_code=item.status_code,
                normalized_data=item.normalized_data,
            )
            db.add(entry)
            log_entry_rows.append(entry)

        db.flush()
        alerts = run_detection_on_entries(db, analysis, log_entry_rows)

        analysis.status = "completed"
        analysis.total_lines = total_lines
        analysis.parsed_lines = len(log_entry_rows)
        analysis.alert_count = len(alerts)
        analysis.completed_at = datetime.now(timezone.utc)
        db.commit()
    except AppError:
        db.rollback()
        storage_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        db.rollback()
        analysis.status = "failed"
        analysis.error_message = f"Processing failed: {type(exc).__name__}"
        analysis.completed_at = datetime.now(timezone.utc)
        db.add(uploaded_record)
        db.add(analysis)
        db.commit()
        raise AppError(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            code="analysis_failed",
            message="Failed to parse and analyze the uploaded log file.",
        ) from exc

    db.refresh(uploaded_record)
    db.refresh(analysis)

    severity_counts = dict(Counter(alert.severity for alert in alerts))
    return UploadAnalysisResponse(
        uploaded_file=UploadedFileResponse.model_validate(uploaded_record),
        analysis=AnalysisResponse.model_validate(analysis),
        severity_counts=severity_counts,
    )


def get_owned_analysis(db: Session, current_user: User, analysis_id: int) -> Analysis:
    """Fetch an Analysis by ID strictly enforcing user ownership."""
    analysis = db.execute(
        select(Analysis)
        .options(joinedload(Analysis.uploaded_file))
        .where(Analysis.id == analysis_id, Analysis.user_id == current_user.id)
    ).scalar_one_or_none()
    if analysis is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="analysis_not_found",
            message="Analysis not found.",
        )
    return analysis


def list_user_analyses(
    db: Session, current_user: User, limit: int = 20, offset: int = 0
) -> PaginatedAnalysesResponse:
    """Return paginated analyses belonging to the authenticated user."""
    total = (
        db.execute(
            select(func.count(Analysis.id)).where(Analysis.user_id == current_user.id)
        ).scalar_one()
        or 0
    )
    rows = (
        db.execute(
            select(Analysis)
            .options(joinedload(Analysis.uploaded_file))
            .where(Analysis.user_id == current_user.id)
            .order_by(Analysis.created_at.desc(), Analysis.id.desc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )
    return PaginatedAnalysesResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=[AnalysisResponse.model_validate(row) for row in rows],
    )


def get_analysis_detail(
    db: Session, current_user: User, analysis_id: int
) -> AnalysisDetailResponse:
    """Return analysis metadata along with persisted severity and category breakdowns."""
    analysis = get_owned_analysis(db, current_user, analysis_id)
    sev_rows = db.execute(
        select(Alert.severity, func.count(Alert.id))
        .where(Alert.analysis_id == analysis.id, Alert.user_id == current_user.id)
        .group_by(Alert.severity)
    ).all()
    cat_rows = db.execute(
        select(Alert.category, func.count(Alert.id))
        .where(Alert.analysis_id == analysis.id, Alert.user_id == current_user.id)
        .group_by(Alert.category)
    ).all()

    return AnalysisDetailResponse(
        analysis=AnalysisResponse.model_validate(analysis),
        severity_counts={sev: count for sev, count in sev_rows},
        category_counts={cat: count for cat, count in cat_rows},
    )


def query_user_log_entries(
    db: Session,
    current_user: User,
    analysis_id: Optional[int] = None,
    q: Optional[str] = None,
    source_ip: Optional[str] = None,
    event_type: Optional[str] = None,
    has_alerts: Optional[bool] = None,
    limit: int = 50,
    offset: int = 0,
) -> PaginatedLogEntriesResponse:
    """Search and filter persisted log entries owned by the current user."""
    if analysis_id is not None:
        get_owned_analysis(db, current_user, analysis_id)

    conditions = [LogEntry.user_id == current_user.id]
    if analysis_id is not None:
        conditions.append(LogEntry.analysis_id == analysis_id)
    if q:
        conditions.append(LogEntry.raw_line.ilike(f"%{q.strip()}%"))
    if source_ip:
        conditions.append(LogEntry.source_ip == source_ip.strip())
    if event_type:
        conditions.append(LogEntry.event_type == event_type.strip())
    if has_alerts is True:
        conditions.append(LogEntry.alerts.any())
    elif has_alerts is False:
        conditions.append(~LogEntry.alerts.any())

    total = db.execute(select(func.count(LogEntry.id)).where(*conditions)).scalar_one() or 0
    rows = (
        db.execute(
            select(LogEntry)
            .options(joinedload(LogEntry.alerts))
            .where(*conditions)
            .order_by(LogEntry.analysis_id.desc(), LogEntry.line_number.asc())
            .limit(limit)
            .offset(offset)
        )
        .unique()
        .scalars()
        .all()
    )

    items = []
    for row in rows:
        dto = LogEntryResponse.model_validate(row)
        dto.alert_ids = [alert.id for alert in row.alerts]
        items.append(dto)

    return PaginatedLogEntriesResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=items,
    )
