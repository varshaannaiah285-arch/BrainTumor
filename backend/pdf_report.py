from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from backend.config import STORAGE_DIR
from backend.models import MriScan, Patient, ScanComparison, User


def generate_clinical_pdf(
    output_rel_path: str,
    report_code: str,
    patient: Patient,
    scan: MriScan,
    reviewer: User,
    comparison: Optional[ScanComparison] = None,
) -> Path:
    """Generate a professionally formatted medical MRI report PDF with embedded scan images."""
    abs_out = (STORAGE_DIR / output_rel_path).resolve()
    abs_out.parent.mkdir(parents=True, exist_ok=True)

    doc = SimpleDocTemplate(
        str(abs_out),
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"NeuroScan AI Report {report_code}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "NSTitle",
        parent=styles["Heading1"],
        fontSize=19,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "NSSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#0284c7"),
        spaceAfter=8,
    )
    section_style = ParagraphStyle(
        "NSSec",
        parent=styles["Heading2"],
        fontSize=11,
        textColor=colors.HexColor("#0f172a"),
        spaceBefore=10,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "NSBody",
        parent=styles["Normal"],
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#334155"),
    )
    warn_style = ParagraphStyle(
        "NSWarn",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#92400e"),
    )

    story = []

    # Header banner
    header_tbl = Table(
        [
            [
                Paragraph("<b>NEUROSCAN AI</b>", title_style),
                Paragraph(
                    f"<b>Report ID:</b> {report_code}<br/>"
                    f"<b>Generated:</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
                    body_style,
                ),
            ]
        ],
        colWidths=[115 * mm, 63 * mm],
    )
    header_tbl.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LINEBELOW", (0, 0), (-1, 0), 1.5, colors.HexColor("#0284c7")),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
            ]
        )
    )
    story.append(header_tbl)
    story.append(Spacer(1, 3 * mm))

    mode_banner = (
        "SYNTHETIC DEMO DATA REPORT — NOT A REAL PATIENT RECORD OR CLINICAL DIAGNOSIS"
        if scan.is_demo or patient.is_demo
        else "CLINICAL DECISION-SUPPORT REPORT — REQUIRES QUALIFIED RADIOLOGIST VERIFICATION"
    )
    banner_tbl = Table([[Paragraph(f"<b>{mode_banner}</b>", warn_style)]], colWidths=[178 * mm])
    banner_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fef3c7")),
                ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#f59e0b")),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(banner_tbl)
    story.append(Spacer(1, 4 * mm))

    # Patient & Scan Info
    story.append(Paragraph("Patient & Acquisition Summary", section_style))
    meta_rows = [
        ["Patient Name", patient.full_name, "Patient ID", patient.patient_code],
        ["Sex / DOB", f"{patient.sex or '—'} / {patient.date_of_birth or '—'}", "Scan Date", str(scan.scan_date)],
        ["MRI Sequence", scan.modality, "File Format", scan.file_format.upper()],
        ["Analysis Mode", scan.analysis_mode.replace("_", " ").title(), "Review Status", scan.review_status.replace("_", " ").title()],
        ["Reviewing Clinician", reviewer.full_name, "Organisation", reviewer.organization or reviewer.department or "NeuroScan AI"],
    ]
    meta_tbl = Table(meta_rows, colWidths=[34 * mm, 55 * mm, 32 * mm, 57 * mm])
    meta_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#f1f5f9")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0f172a")),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    story.append(meta_tbl)

    # Embedded MRI + Segmentation images
    story.append(Paragraph("MRI & Segmentation Visualisation", section_style))
    orig_abs = STORAGE_DIR / scan.original_image_path
    overlay_abs = STORAGE_DIR / scan.overlay_image_path if scan.overlay_image_path else None
    img_cells = []
    cap_cells = []
    if orig_abs.is_file():
        img_cells.append(RLImage(str(orig_abs), width=80 * mm, height=80 * mm, kind="proportional"))
        cap_cells.append(Paragraph("<b>Original MRI Slice</b>", sub_style))
    if overlay_abs and overlay_abs.is_file():
        img_cells.append(RLImage(str(overlay_abs), width=80 * mm, height=80 * mm, kind="proportional"))
        cap_cells.append(Paragraph("<b>Segmentation Overlay (Candidate Region)</b>", sub_style))
    if img_cells:
        img_tbl = Table([img_cells, cap_cells], colWidths=[89 * mm] * len(img_cells))
        img_tbl.setStyle(
            TableStyle(
                [
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#020617")),
                    ("TOPPADDING", (0, 0), (-1, 0), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, 0), 4),
                ]
            )
        )
        story.append(img_tbl)

    # Measurements Table
    story.append(Paragraph("Tumour Size & Volumetric Calculation", section_style))
    spacing_str = (
        f"{scan.spacing_x_mm} × {scan.spacing_y_mm} × {scan.spacing_z_mm or '—'} mm"
        if scan.calibration_available
        else "Unavailable"
    )
    vox_val = scan.segmented_voxels if scan.segmented_voxels is not None else scan.segmented_area_px
    meas_rows = [
        ["Metric", "Value", "Source / Notes"],
        ["Candidate Regions", str(scan.candidate_region_count), "Adaptive segmentation contour detection"],
        ["Length (Longest Axis)", f"{scan.length_mm} mm" if scan.length_mm is not None else "Unavailable", f"Calibration: {scan.calibration_source}"],
        ["Width (Perpendicular)", f"{scan.width_mm} mm" if scan.width_mm is not None else "Unavailable", "Derived from bounding geometry"],
        ["Height (Z-axis)", f"{scan.height_mm} mm" if scan.height_mm is not None else "Unavailable", f"Slices analysed: {scan.slice_count}"],
        ["Segmented Voxels / Pixels", f"{vox_val:,}", f"Voxel spacing: {spacing_str}"],
        ["Estimated Volume", f"{scan.volume_cm3} cm³" if scan.volume_cm3 is not None else "Unavailable", "Voxels × dx × dy × dz ÷ 1000"],
    ]
    meas_tbl = Table(meas_rows, colWidths=[52 * mm, 46 * mm, 80 * mm])
    meas_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    story.append(meas_tbl)

    # Optional Comparison Section
    if comparison is not None and comparison.deltas_json:
        story.append(Paragraph("Previous MRI Comparison", section_style))
        vol_delta = comparison.deltas_json.get("volume_cm3")
        area_delta = comparison.deltas_json.get("area_px")
        delta_text = (
            f"Volume delta: {vol_delta['absolute']:+} cm³ ({vol_delta['percent']:+}%)"
            if vol_delta and vol_delta.get("percent") is not None
            else (
                f"Area delta: {area_delta['absolute']:+} px"
                if area_delta
                else "See longitudinal viewer for details."
            )
        )
        story.append(
            Paragraph(
                f"Interval between scans: <b>{comparison.days_between} day(s)</b>. {delta_text}. "
                f"{comparison.summary_notes or ''}",
                body_style,
            )
        )

    # Notes & Disclaimer
    story.append(Paragraph("Clinician Notes & Medical Disclaimer", section_style))
    story.append(
        Paragraph(
            scan.clinician_notes
            or "Generated for demonstration and clinical decision-support review. No clinical diagnosis is asserted by this report.",
            body_style,
        )
    )
    story.append(Spacer(1, 3 * mm))
    story.append(
        Paragraph(
            "Disclaimer: NeuroScan AI is a clinical decision-support prototype. Automated outputs "
            "and synthetic demo phantoms are not medical diagnoses and must be independently reviewed "
            "by a qualified radiologist or physician.",
            warn_style,
        )
    )

    doc.build(story)
    return abs_out
