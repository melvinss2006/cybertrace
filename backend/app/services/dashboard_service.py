"""Database-backed dashboard summary calculations."""

from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.alert import Alert
from app.models.analysis import Analysis
from app.models.log_entry import LogEntry
from app.models.uploaded_file import UploadedFile
from app.models.user import User
from app.schemas.alerts_dashboard import (
    CategoryCountItem,
    DashboardSummaryResponse,
    TrendPointItem,
)
from app.services.alert_service import serialize_alert
from app.services.upload_service import _build_analysis_response


def get_dashboard_summary(db: Session, current_user: User) -> DashboardSummaryResponse:
    """Compute real DB-backed dashboard metrics and empty-state defaults for a user."""
    total_uploads = (
        db.execute(
            select(func.count(UploadedFile.id)).where(UploadedFile.user_id == current_user.id)
        ).scalar_one()
        or 0
    )
    total_analyses = (
        db.execute(
            select(func.count(Analysis.id)).where(Analysis.user_id == current_user.id)
        ).scalar_one()
        or 0
    )
    completed_analyses = (
        db.execute(
            select(func.count(Analysis.id)).where(
                Analysis.user_id == current_user.id, Analysis.status == "completed"
            )
        ).scalar_one()
        or 0
    )
    total_log_entries = (
        db.execute(
            select(func.count(LogEntry.id)).where(LogEntry.user_id == current_user.id)
        ).scalar_one()
        or 0
    )
    total_alerts = (
        db.execute(
            select(func.count(Alert.id)).where(Alert.user_id == current_user.id)
        ).scalar_one()
        or 0
    )
    suspicious_entries = (
        db.execute(
            select(func.count(func.distinct(Alert.log_entry_id))).where(
                Alert.user_id == current_user.id, Alert.log_entry_id.is_not(None)
            )
        ).scalar_one()
        or 0
    )
    open_alerts = (
        db.execute(
            select(func.count(Alert.id)).where(
                Alert.user_id == current_user.id, Alert.status == "open"
            )
        ).scalar_one()
        or 0
    )

    severity_counts = {"low": 0, "medium": 0, "high": 0, "critical": 0}
    sev_rows = db.execute(
        select(Alert.severity, func.count(Alert.id))
        .where(Alert.user_id == current_user.id)
        .group_by(Alert.severity)
    ).all()
    for sev, count in sev_rows:
        severity_counts[sev] = count

    status_counts = {
        "open": 0,
        "investigating": 0,
        "reviewed": 0,
        "resolved": 0,
        "false_positive": 0,
    }
    status_rows = db.execute(
        select(Alert.status, func.count(Alert.id))
        .where(Alert.user_id == current_user.id)
        .group_by(Alert.status)
    ).all()
    for st, count in status_rows:
        status_counts[st] = count

    cat_rows = db.execute(
        select(Alert.category, func.count(Alert.id))
        .where(Alert.user_id == current_user.id)
        .group_by(Alert.category)
        .order_by(func.count(Alert.id).desc())
    ).all()
    category_counts = [
        CategoryCountItem(category=cat, count=count) for cat, count in cat_rows
    ]

    alert_dates = (
        db.execute(
            select(Alert.created_at)
            .where(Alert.user_id == current_user.id)
            .order_by(Alert.created_at.asc())
        )
        .scalars()
        .all()
    )
    date_counter = Counter(dt.date().isoformat() for dt in alert_dates if dt is not None)
    daily_trend = [
        TrendPointItem(date=day, count=cnt) for day, cnt in sorted(date_counter.items())
    ]

    recent_analyses_rows = (
        db.execute(
            select(Analysis)
            .options(joinedload(Analysis.uploaded_file))
            .where(Analysis.user_id == current_user.id)
            .order_by(Analysis.created_at.desc(), Analysis.id.desc())
            .limit(5)
        )
        .scalars()
        .all()
    )
    recent_alerts_rows = (
        db.execute(
            select(Alert)
            .options(joinedload(Alert.log_entry))
            .where(Alert.user_id == current_user.id)
            .order_by(Alert.created_at.desc(), Alert.id.desc())
            .limit(5)
        )
        .scalars()
        .all()
    )

    serialized_analyses = [_build_analysis_response(db, a) for a in recent_analyses_rows]
    serialized_alerts = [serialize_alert(a) for a in recent_alerts_rows]

    return DashboardSummaryResponse(
        total_uploads=total_uploads,
        total_files=total_uploads,
        total_analyses=total_analyses,
        completed_analyses=completed_analyses,
        total_log_entries=total_log_entries,
        total_entries=total_log_entries,
        total_alerts=total_alerts,
        suspicious_entries=suspicious_entries,
        open_alerts=open_alerts,
        severity_counts=severity_counts,
        status_counts=status_counts,
        category_counts=category_counts,
        category_distribution=category_counts,
        daily_alert_trend=daily_trend,
        daily_trend=daily_trend,
        recent_analyses=serialized_analyses,
        recent_alerts=serialized_alerts,
        latest_alerts=serialized_alerts,
    )
