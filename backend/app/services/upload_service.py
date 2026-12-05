"""File upload validation, safe storage, analysis execution, and log queries."""

import hashlib
from collections import Counter
from datetime import date as DateType
from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4

from fastapi import UploadFile as FastAPIUploadFile
from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.detection_rules.engine import run_detection_on_entries
from app.detection_rules.rules import SINGLE_LINE_REGEX_RULES
from app.models.alert import Alert
from app.models.analysis import Analysis
from app.models.log_entry import LogEntry
from app.models.uploaded_file import UploadedFile
from app.models.user import User
from app.schemas.analysis import (
    AnalysisResponse,
    LogAlertRef,
    LogEntryResponse,
    LogMatchSpan,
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


def _build_analysis_response(db: Session, analysis: Analysis) -> AnalysisResponse:
    """Serialize an Analysis ORM row with frontend-compatible progress & counts."""
    sev_rows = db.execute(
        select(Alert.severity, func.count(Alert.id))
        .where(Alert.analysis_id == analysis.id)
        .group_by(Alert.severity)
    ).all()
    cat_rows = db.execute(
        select(Alert.category, func.count(Alert.id))
        .where(Alert.analysis_id == analysis.id)
        .group_by(Alert.category)
    ).all()
    suspicious_entries_count = (
        db.execute(
            select(func.count(func.distinct(Alert.log_entry_id))).where(
                Alert.analysis_id == analysis.id, Alert.log_entry_id.is_not(None)
            )
        ).scalar_one()
        or 0
    )

    severity_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    for sev, count in sev_rows:
        severity_counts[sev] = count
    category_counts = {cat: count for cat, count in cat_rows}

    filename = (
        analysis.uploaded_file.original_filename
        if analysis.uploaded_file is not None
        else f"analysis-{analysis.id}"
    )
    progress = 100 if analysis.status in {"completed", "failed"} else 50
    suspicious_count = max(suspicious_entries_count, analysis.alert_count)

    dto = AnalysisResponse.model_validate(analysis)
    dto.file_id = analysis.uploaded_file_id
    dto.filename = filename
    dto.progress = progress
    dto.total_entries = analysis.parsed_lines
    dto.processed_entries = analysis.parsed_lines
    dto.suspicious_count = suspicious_count
    dto.severity_counts = severity_counts
    dto.category_counts = category_counts
    dto.error = analysis.error_message
    return dto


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
    analysis_dto = _build_analysis_response(db, analysis)
    return UploadAnalysisResponse(
        id=uploaded_record.id,
        filename=uploaded_record.original_filename,
        size=uploaded_record.file_size_bytes,
        uploaded_file=UploadedFileResponse.model_validate(uploaded_record),
        analysis=analysis_dto,
        severity_counts=severity_counts,
    )


def start_or_get_analysis_for_file(
    db: Session, current_user: User, file_id: int
) -> AnalysisResponse:
    """Return the analysis for an owned uploaded file (for POST /analyses)."""
    uploaded = db.execute(
        select(UploadedFile).where(
            UploadedFile.id == file_id, UploadedFile.user_id == current_user.id
        )
    ).scalar_one_or_none()
    if uploaded is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="uploaded_file_not_found",
            message="Uploaded file not found.",
        )

    analysis = db.execute(
        select(Analysis)
        .options(joinedload(Analysis.uploaded_file))
        .where(
            Analysis.uploaded_file_id == uploaded.id,
            Analysis.user_id == current_user.id,
        )
        .order_by(Analysis.id.desc())
    ).scalar_one_or_none()
    if analysis is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="analysis_not_found",
            message="Analysis not found for this uploaded file.",
        )
    return _build_analysis_response(db, analysis)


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
        items=[_build_analysis_response(db, row) for row in rows],
    )


def get_analysis_detail(
    db: Session, current_user: User, analysis_id: int
) -> AnalysisResponse:
    """Return analysis metadata along with persisted severity and category breakdowns."""
    analysis = get_owned_analysis(db, current_user, analysis_id)
    return _build_analysis_response(db, analysis)


def _compute_line_matches(raw_line: str) -> list[LogMatchSpan]:
    """Compute character match spans on raw_line for highlighting in LogExplorer."""
    spans: list[LogMatchSpan] = []
    for rule_def in SINGLE_LINE_REGEX_RULES:
        if rule_def.compiled_regex is None:
            continue
        match = rule_def.compiled_regex.search(raw_line)
        if match:
            spans.append(
                LogMatchSpan(start=match.start(), end=match.end(), rule_id=rule_def.rule_code)
            )
    return spans


def serialize_log_entry(row: LogEntry) -> LogEntryResponse:
    """Convert a LogEntry ORM row to a dual-compatible LogEntryResponse DTO."""
    level = (
        str(row.normalized_data.get("level"))
        if isinstance(row.normalized_data, dict) and row.normalized_data.get("level")
        else None
    )
    suspicious = len(row.alerts) > 0
    return LogEntryResponse(
        id=row.id,
        analysis_id=row.analysis_id,
        line_number=row.line_number,
        raw_line=row.raw_line,
        raw=row.raw_line,
        parsed_timestamp=row.parsed_timestamp,
        timestamp=row.parsed_timestamp or row.created_at,
        level=level,
        source_ip=row.source_ip,
        ip=row.source_ip,
        username=row.username,
        event_type=row.event_type,
        http_method=row.http_method,
        request_path=row.request_path,
        status_code=row.status_code,
        normalized_data=row.normalized_data,
        suspicious=suspicious,
        matches=_compute_line_matches(row.raw_line) if suspicious else [],
        alerts=[
            LogAlertRef(
                id=alert.id,
                severity=alert.severity,
                rule_name=alert.title,
                category=alert.category,
            )
            for alert in row.alerts
        ],
        alert_ids=[alert.id for alert in row.alerts],
    )


def query_user_log_entries(
    db: Session,
    current_user: User,
    analysis_id: Optional[int] = None,
    q: Optional[str] = None,
    source_ip: Optional[str] = None,
    event_type: Optional[str] = None,
    level: Optional[str] = None,
    date_str: Optional[str] = None,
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
    if level:
        conditions.append(LogEntry.raw_line.ilike(f"%{level.strip()}%"))
    if date_str:
        try:
            day = DateType.fromisoformat(date_str.strip())
            start_dt = datetime.combine(day, time.min, tzinfo=timezone.utc)
            end_dt = start_dt + timedelta(days=1)
            conditions.append(
                func.coalesce(LogEntry.parsed_timestamp, LogEntry.created_at) >= start_dt
            )
            conditions.append(
                func.coalesce(LogEntry.parsed_timestamp, LogEntry.created_at) < end_dt
            )
        except ValueError:
            pass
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

    items = [serialize_log_entry(row) for row in rows]
    return PaginatedLogEntriesResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=items,
    )
