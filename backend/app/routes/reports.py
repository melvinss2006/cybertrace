"""PDF report download endpoints."""

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.common import ErrorResponse
from app.services.report_service import generate_analysis_pdf
from app.utils.security import get_current_user

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get(
    "/analyses/{analysis_id}/pdf",
    responses={
        200: {"content": {"application/pdf": {}}},
        401: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    },
)
def download_analysis_pdf_report(
    analysis_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Generate and stream a PDF security report for a persisted analysis."""
    pdf_bytes, filename = generate_analysis_pdf(db, current_user, analysis_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
