"""PDF report generation strictly from persisted analysis and alert records."""

import io
from collections import Counter
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.alert import Alert
from app.models.user import User
from app.services.upload_service import get_owned_analysis

_CATEGORY_RECOMMENDATIONS: dict[str, str] = {
    "authentication": (
        "Review failed authentication sources, enforce account lockout or MFA where "
        "appropriate, and verify whether repeated failures align with expected user activity."
    ),
    "brute_force": (
        "Correlate high-frequency failed login clusters against firewall/gateway logs, "
        "rate-limit or block abusive source IPs, and audit targeted accounts for compromise."
    ),
    "injection": (
        "Inspect application endpoints matching SQL injection probe patterns, verify "
        "strict parameterized queries/prepared statements, and review WAF/input validation."
    ),
    "web_probe": (
        "Confirm HTTP status codes for path-traversal or sensitive-file probes, enforce "
        "path canonicalization, and ensure hidden dotfiles or admin endpoints are restricted."
    ),
    "network": (
        "Audit log producers or upstream proxy headers (e.g., X-Forwarded-For) where "
        "malformed or unvalidated IP strings were observed."
    ),
}


def _build_recommendations(categories: set[str], total_alerts: int) -> list[str]:
    """Generate evidence-based recommendations matching observed alert categories."""
    if total_alerts == 0:
        return [
            "No suspicious patterns matched the configured rules in this log file. "
            "Continue routine monitoring and retain logs according to policy."
        ]
    recs = [
        _CATEGORY_RECOMMENDATIONS[cat]
        for cat in sorted(categories)
        if cat in _CATEGORY_RECOMMENDATIONS
    ]
    if not recs:
        recs.append(
            "Review flagged log lines in context alongside server telemetry before "
            "escalating suspicious patterns as confirmed security incidents."
        )
    return recs


def generate_analysis_pdf(
    db: Session, current_user: User, analysis_id: int
) -> tuple[bytes, str]:
    """Build a PDF report from persisted analysis data and return (bytes, filename)."""
    analysis = get_owned_analysis(db, current_user, analysis_id)
    alerts = (
        db.execute(
            select(Alert)
            .where(Alert.analysis_id == analysis.id, Alert.user_id == current_user.id)
            .order_by(Alert.line_number.asc(), Alert.id.asc())
        )
        .scalars()
        .all()
    )

    uploaded = analysis.uploaded_file
    original_filename = uploaded.original_filename if uploaded else f"analysis-{analysis.id}"
    is_demo = bool(uploaded.is_demo_sample) if uploaded else False
    content_hash = (uploaded.content_hash or "N/A") if uploaded else "N/A"

    severity_counts = Counter(a.severity for a in alerts)
    category_counts = Counter(a.category for a in alerts)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title=f"CyberTrace Report - Analysis {analysis.id}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CTTitle", parent=styles["Heading1"], fontSize=18, textColor=colors.HexColor("#0f172a")
    )
    h2_style = ParagraphStyle(
        "CTH2",
        parent=styles["Heading2"],
        fontSize=13,
        spaceBefore=12,
        spaceAfter=6,
        textColor=colors.HexColor("#1e293b"),
    )
    body_style = ParagraphStyle("CTBody", parent=styles["Normal"], fontSize=9.5, leading=13)
    mono_style = ParagraphStyle(
        "CTMono", parent=styles["Code"], fontSize=8, leading=10.5, wordWrap="CJK"
    )
    notice_style = ParagraphStyle(
        "CTNotice",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#92400e"),
        backColor=colors.HexColor("#fef3c7"),
        borderPadding=6,
    )

    story = [
        Paragraph("CyberTrace — Log Analysis Security Report", title_style),
        Spacer(1, 6),
        Paragraph(
            f"Generated UTC: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')} "
            f"| Analyst: {escape(current_user.username)}",
            body_style,
        ),
        Spacer(1, 10),
    ]

    if is_demo:
        story.append(
            Paragraph(
                "<b>DEMO / SAMPLE LOG NOTICE:</b> This file was flagged as sample/demo data. "
                "Findings below are for demonstration/testing only and do not represent a real incident.",
                notice_style,
            )
        )
        story.append(Spacer(1, 10))

    # Analysis Metadata Table
    story.append(Paragraph("1. Analysis Metadata", h2_style))
    meta_rows = [
        ["Analysis ID", str(analysis.id), "Status", analysis.status],
        ["Original Filename", escape(original_filename), "Demo Sample", "Yes" if is_demo else "No"],
        ["Total Lines", str(analysis.total_lines), "Parsed Entries", str(analysis.parsed_lines)],
        ["Total Alerts", str(len(alerts)), "SHA-256", content_hash[:24] + ("..." if len(content_hash) > 24 else "")],
    ]
    meta_table = Table(meta_rows, colWidths=[1.3 * inch, 2.2 * inch, 1.3 * inch, 2.3 * inch])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#f1f5f9")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(meta_table)

    # Severity & Category Summary
    story.append(Paragraph("2. Severity & Category Breakdown", h2_style))
    summary_rows = [["Severity", "Count", "Category", "Count"]]
    sev_keys = ["critical", "high", "medium", "low"]
    cat_items = sorted(category_counts.items()) or [("none", 0)]
    max_rows = max(len(sev_keys), len(cat_items))
    for i in range(max_rows):
        s_k = sev_keys[i] if i < len(sev_keys) else ""
        s_v = str(severity_counts.get(s_k, 0)) if s_k else ""
        c_k, c_v = (cat_items[i][0], str(cat_items[i][1])) if i < len(cat_items) else ("", "")
        summary_rows.append([s_k, s_v, c_k, c_v])

    summary_table = Table(summary_rows, colWidths=[1.75 * inch, 1.0 * inch, 3.1 * inch, 1.25 * inch])
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(summary_table)

    # Findings Section
    story.append(Paragraph("3. Persisted Findings & Original Evidence", h2_style))
    if not alerts:
        story.append(
            Paragraph("No detection rules matched entries in this analysis.", body_style)
        )
    else:
        for alert in alerts[:50]:
            story.append(
                Paragraph(
                    f"<b>[{escape(alert.severity.upper())}] {escape(alert.rule_code)}</b> — "
                    f"{escape(alert.title)} (Line {alert.line_number or 'N/A'}, "
                    f"Confidence: {escape(alert.confidence)}, Status: {escape(alert.status)})",
                    body_style,
                )
            )
            story.append(
                Paragraph(f"Evidence: {escape(alert.matched_line[:300])}", mono_style)
            )
            story.append(Paragraph(f"Explanation: {escape(alert.explanation)}", body_style))
            story.append(Spacer(1, 6))
        if len(alerts) > 50:
            story.append(
                Paragraph(
                    f"<i>Showing first 50 of {len(alerts)} persisted alerts.</i>", body_style
                )
            )

    # Recommendations Section
    story.append(Paragraph("4. Evidence-Based Recommendations", h2_style))
    for rec in _build_recommendations(set(category_counts.keys()), len(alerts)):
        story.append(Paragraph(f"• {escape(rec)}", body_style))
        story.append(Spacer(1, 3))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    filename = f"cybertrace-report-analysis-{analysis.id}.pdf"
    return pdf_bytes, filename
