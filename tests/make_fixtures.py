#!/usr/bin/env python3
"""Generate the synthetic sample PDFs used by SignLane's E2E tests and
the in-app "Try a sample form" button.

Outputs (in site/tests/fixtures/ and site/assets/samples/):
  * sample-form.pdf   — 2-page PDF with AcroForm fields on page 1
                        (3 text fields, dropdown, radio group, 2 checkboxes)
                        and a confidential text block on page 2.
  * sample-plain.pdf  — 2-page flat PDF (no form fields): agreement page 1
                        + confidential addendum on page 2.

No real personal data is used; every value is synthetic.
"""
import io
import pathlib
import random
import shutil

from PIL import Image, ImageDraw
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

HERE = pathlib.Path(__file__).resolve().parent
FIX = HERE / "fixtures"
SAMPLES = HERE.parent / "assets" / "samples"
FIX.mkdir(parents=True, exist_ok=True)
SAMPLES.mkdir(parents=True, exist_ok=True)

W, H = LETTER  # 612 x 792 pt

# Shared geometry constants (PDF points) that the E2E tests rely on.
SECRET_RECT_PT = (66, H - 250, 300, 66)   # x, y, w, h around page-2 secret block
PLAIN_SECRET_RECT_PT = (66, H - 250, 320, 96)


def _field_kwargs(**kw):
    base = dict(
        borderStyle="inset",
        borderColor=HexColor("#4b5563"),
        fillColor=HexColor("#f8fafc"),
        textColor=HexColor("#111827"),
        fontName="Helvetica",
        fontSize=11,
        forceBorder=True,
    )
    base.update(kw)
    return base


def make_form_pdf(path: pathlib.Path):
    c = canvas.Canvas(str(path), pagesize=LETTER)
    c.setTitle("Sample Rental Application Form")
    c.setAuthor("SignLane test fixture")

    # ---------------- Page 1: AcroForm ----------------
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 20)
    c.drawString(72, H - 90, "RENTAL APPLICATION FORM")
    c.setFont("Helvetica", 10)
    c.setFillColor(HexColor("#4b5563"))
    c.drawString(72, H - 108, "Sample form for SignLane testing — all names and numbers are synthetic.")

    form = c.acroForm

    def label(x, y, text):
        c.setFillColor(HexColor("#111827"))
        c.setFont("Helvetica-Bold", 9)
        c.drawString(x, y, text)

    # Row 1: full_name + email
    label(72, H - 152, "FULL NAME")
    form.textfield(name="full_name", x=72, y=H - 184, width=220, height=24, **_field_kwargs())
    label(320, H - 152, "EMAIL")
    form.textfield(name="email", x=320, y=H - 184, width=220, height=24, **_field_kwargs())

    # Row 2: address (Korean text test)
    label(72, H - 220, "ADDRESS")
    form.textfield(name="address", x=72, y=H - 252, width=468, height=24, **_field_kwargs())

    # Row 3: country dropdown + employment radio group
    label(72, H - 288, "COUNTRY")
    form.choice(
        name="country",
        options=["United States", "South Korea", "Japan", "Germany"],
        x=72,
        y=H - 320,
        width=220,
        height=24,
        value="United States",
        **_field_kwargs(),
    )
    label(320, H - 288, "EMPLOYMENT STATUS")
    for value, x in (("Employed", 320), ("Self-employed", 418), ("Student", 536)):
        form.radio(
            name="employment",
            value=value,
            selected=False,
            x=x,
            y=H - 318,
            buttonStyle="circle",
            borderStyle="solid",
            borderColor=HexColor("#4b5563"),
            fillColor=HexColor("#f8fafc"),
            forceBorder=True,
            size=12,
        )
        c.setFillColor(HexColor("#111827"))
        c.setFont("Helvetica", 10)
        c.drawString(x + 17, H - 315, value)

    # Row 4: checkboxes
    form.checkbox(
        name="agree_terms",
        x=72,
        y=H - 372,
        buttonStyle="check",
        borderStyle="solid",
        borderColor=HexColor("#4b5563"),
        fillColor=HexColor("#f8fafc"),
        forceBorder=True,
        size=14,
    )
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica", 10)
    c.drawString(94, H - 369, "I agree to the terms and privacy policy.")

    form.checkbox(
        name="newsletter",
        x=72,
        y=H - 404,
        buttonStyle="check",
        borderStyle="solid",
        borderColor=HexColor("#4b5563"),
        fillColor=HexColor("#f8fafc"),
        forceBorder=True,
        size=14,
    )
    c.drawString(94, H - 401, "Send me occasional updates.")

    # Signature line
    c.setFont("Helvetica-Bold", 9)
    c.drawString(72, H - 470, "APPLICANT SIGNATURE")
    c.setLineWidth(0.7)
    c.setStrokeColor(HexColor("#6b7280"))
    c.line(72, H - 500, 340, H - 500)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(372, H - 470, "DATE")
    c.line(372, H - 500, 540, H - 500)

    c.showPage()

    # ---------------- Page 2: confidential text block ----------------
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 16)
    c.drawString(72, H - 90, "APPLICANT STATEMENT")
    c.setFont("Helvetica", 11)
    c.drawString(72, H - 126, "The information provided in this application is true and complete.")
    c.drawString(72, H - 144, "Keep the following details strictly confidential:")

    # Secret block inside SECRET_RECT_PT
    c.setFillColor(HexColor("#fef2f2"))
    c.rect(SECRET_RECT_PT[0] + 4, SECRET_RECT_PT[1] + 10, SECRET_RECT_PT[2] - 12, SECRET_RECT_PT[3] - 14, stroke=0, fill=1)
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 12)
    c.drawString(72, H - 200, "SSN: 123-45-6789")
    c.drawString(72, H - 218, "Bank Account: 987-654-3210")
    c.drawString(72, H - 236, "Verification Code: ZEBRA-7731")

    c.setFont("Helvetica", 11)
    c.drawString(72, H - 292, "Reference: Applicant ID APP-2026-0042")
    c.drawString(72, H - 310, "Thank you for applying.")
    c.showPage()
    c.save()


def make_plain_pdf(path: pathlib.Path):
    c = canvas.Canvas(str(path), pagesize=LETTER)
    c.setTitle("Sample Service Agreement")
    c.setAuthor("SignLane test fixture")

    # ---------------- Page 1 ----------------
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 20)
    c.drawString(72, H - 90, "SERVICE AGREEMENT")
    c.setFont("Helvetica", 11)
    c.drawString(72, H - 130, "This Agreement is entered into between Acme Studio and the Client.")
    c.drawString(72, H - 150, "Scope: design and consulting services described in Exhibit A.")
    c.drawString(72, H - 170, "Payment: invoice due within 14 days of receipt.")
    c.drawString(72, H - 190, "Term: twelve months from the effective date.")
    c.drawString(72, H - 210, "Either party may terminate with 30 days written notice.")

    # Signature / date / initials lines
    c.setFont("Helvetica-Bold", 9)
    c.drawString(72, H - 318, "SIGNED BY")
    c.line(72, H - 358, 330, H - 358)
    c.drawString(372, H - 318, "DATE")
    c.line(372, H - 358, 540, H - 358)
    c.drawString(72, H - 418, "INITIALS")
    c.line(72, H - 448, 190, H - 448)
    c.setFont("Helvetica", 9)
    c.drawString(72, H - 386, "Signature of authorized representative")

    c.setFont("Helvetica", 9)
    c.setFillColor(HexColor("#6b7280"))
    c.drawString(72, H - 740, "Page 1 of 2 · Synthetic sample document")
    c.showPage()

    # ---------------- Page 2: confidential addendum ----------------
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 16)
    c.drawString(72, H - 90, "CONFIDENTIAL ADDENDUM")
    c.setFont("Helvetica", 11)
    c.drawString(72, H - 126, "The following credentials are shared for billing purposes only:")

    c.setFillColor(HexColor("#fef2f2"))
    c.rect(PLAIN_SECRET_RECT_PT[0] + 4, PLAIN_SECRET_RECT_PT[1] + 10, PLAIN_SECRET_RECT_PT[2] - 12, PLAIN_SECRET_RECT_PT[3] - 14, stroke=0, fill=1)
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 12)
    c.drawString(72, H - 178, "Client reference: FALCON-9042")
    c.drawString(72, H - 200, "Access token: 77aa-91bc-44de")
    c.drawString(72, H - 222, "Billing contact: billing@falcon-example.test")
    c.drawString(72, H - 244, "Routing number: 021000021")

    c.setFont("Helvetica", 11)
    c.drawString(72, H - 310, "Redact this page before sharing the document.")
    c.setFont("Helvetica", 9)
    c.setFillColor(HexColor("#6b7280"))
    c.drawString(72, H - 740, "Page 2 of 2 · Synthetic sample document")
    c.showPage()
    c.save()


def make_rotated_pdf(path: pathlib.Path):
    """Single-page PDF whose page is rotated 90° clockwise (/Rotate 90)."""
    from pypdf import PdfReader, PdfWriter

    tmp = path.with_suffix(".tmp.pdf")
    c = canvas.Canvas(str(tmp), pagesize=LETTER)
    c.setTitle("Rotated Page Sample")
    c.setFillColor(HexColor("#111827"))
    c.setFont("Helvetica-Bold", 18)
    c.drawString(72, H - 90, "ROTATED PAGE SAMPLE")
    c.setFont("Helvetica", 11)
    c.drawString(72, H - 120, "This page is rotated 90 degrees clockwise (/Rotate 90).")
    c.drawString(72, H - 160, "SECRET ON ROTATED PAGE: OTTER-5512")
    c.showPage()
    c.save()

    writer = PdfWriter()
    reader = PdfReader(str(tmp))
    page = reader.pages[0]
    page.rotate(90)
    writer.add_page(page)
    writer.add_metadata({"/Title": "Rotated Page Sample", "/Author": "SignLane test fixture"})
    with open(path, "wb") as fh:
        writer.write(fh)
    tmp.unlink()


def make_pages5_pdf(path: pathlib.Path):
    """Five-page flat PDF used to test Split / Extract ranges and thumbnails."""
    c = canvas.Canvas(str(path), pagesize=LETTER)
    c.setTitle("Five Page Split Sample")
    c.setAuthor("SignLane test fixture")
    for n in range(1, 6):
        c.setFillColor(HexColor("#111827"))
        c.setFont("Helvetica-Bold", 22)
        c.drawString(72, H - 96, f"EXTRACT PAGE {n} OF 5")
        c.setFont("Helvetica", 12)
        c.drawString(72, H - 130, f"Unique marker for split testing: PAGE-TOKEN-{n}")
        c.drawString(72, H - 154, f"This is page {n} of the five-page split fixture.")
        c.setFont("Helvetica", 9)
        c.setFillColor(HexColor("#6b7280"))
        c.drawString(72, H - 740, f"Page {n} of 5 · Synthetic split fixture")
        c.showPage()
    c.save()


def _heavy_page_image(seed: int, width: int = 2400, height: int = 3200) -> Image.Image:
    img = Image.new("RGB", (width, height), "white")
    d = ImageDraw.Draw(img)
    rnd = random.Random(seed)
    # Soft gradient bands so the image compresses well as JPEG when downsampled.
    for y in range(0, height, 16):
        r = 30 + int(190 * y / height)
        g = 90 + int(110 * y / height)
        b = 200 - int(150 * y / height)
        d.rectangle([0, y, width, y + 16], fill=(r, g, b))
    # Colorful blocks and "photo-like" structure.
    for _ in range(160):
        x0 = rnd.randrange(0, width - 120)
        y0 = rnd.randrange(0, height - 120)
        ww = rnd.randrange(60, 420)
        hh = rnd.randrange(60, 360)
        color = (rnd.randrange(20, 240), rnd.randrange(20, 240), rnd.randrange(20, 240))
        d.rounded_rectangle([x0, y0, min(width, x0 + ww), min(height, y0 + hh)], radius=24, fill=color)
    # Fine deterministic speckle to mimic texture without being pure noise.
    for _ in range(12000):
        x = rnd.randrange(0, width)
        y = rnd.randrange(0, height)
        c = rnd.randrange(0, 255)
        d.point((x, y), fill=(c, c, c))
    return img


def make_heavy_pdf(path: pathlib.Path):
    """Two-page image-heavy PDF that shrinks a lot when rasterized/compressed."""
    c = canvas.Canvas(str(path), pagesize=LETTER)
    c.setTitle("Heavy Image PDF for Compression")
    c.setAuthor("SignLane test fixture")
    for n in range(1, 3):
        img = _heavy_page_image(1000 + n)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=96)
        buf.seek(0)
        c.drawImage(ImageReader(buf), 0, 0, width=W, height=H)
        c.setFillColor(HexColor("#ffffff"))
        c.setFont("Helvetica-Bold", 20)
        c.drawString(36, H - 48, f"HEAVY IMAGE PAGE {n}")
        c.showPage()
    c.save()


def main():
    form = FIX / "sample-form.pdf"
    plain = FIX / "sample-plain.pdf"
    rotated = FIX / "sample-rotated.pdf"
    pages5 = FIX / "sample-pages5.pdf"
    heavy = FIX / "sample-heavy.pdf"
    make_form_pdf(form)
    make_plain_pdf(plain)
    make_rotated_pdf(rotated)
    make_pages5_pdf(pages5)
    make_heavy_pdf(heavy)
    for p in (form, plain, rotated):
        shutil.copy2(p, SAMPLES / p.name)
        print(f"wrote {p} ({p.stat().st_size} bytes) and {SAMPLES / p.name}")
    for p in (pages5, heavy):
        print(f"wrote {p} ({p.stat().st_size} bytes)")
    print("SECRET_RECT_PT:", SECRET_RECT_PT)
    print("PLAIN_SECRET_RECT_PT:", PLAIN_SECRET_RECT_PT)


if __name__ == "__main__":
    main()
