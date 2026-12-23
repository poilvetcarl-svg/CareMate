"""
Safety bracelet: phone clean-up, QR link and the printable A4 sheet.

The QR code ends up on a physical object, so its address must never change once
printed: keep the /s/<token> route working for good.
"""
import os
import re
import secrets

import qrcode
from fpdf import FPDF

BASE_URL = os.environ.get("SAFETY_TAG_BASE_URL", "https://mycaremate.me").rstrip("/")
# No 0/O, 1/I/L: the code is also printed as text and may be typed by hand
_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

INK, TEAL, GREY = (22, 21, 26), (20, 124, 117), (107, 104, 115)


def new_token(length=10):
    return "".join(secrets.choice(_ALPHABET) for _ in range(length))


def tag_url(token):
    return f"{BASE_URL}/s/{token}"


def clean_phone(raw):
    """Return an international number such as +628123456789, or None if unusable."""
    raw = (raw or "").strip()
    if re.search(r"[^\d+\s().-]", raw):
        return None
    digits = re.sub(r"\D", "", raw)
    if raw.startswith("+"):
        pass
    elif digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = "62" + digits[1:]
    elif digits.startswith("8"):
        digits = "62" + digits
    if digits.startswith("620"):            # +62 0812..., a common slip
        digits = "62" + digits[3:]
    return "+" + digits if 9 <= len(digits) <= 15 and digits[0] != "0" else None


def pretty_phone(phone):
    """+628123456789 -> 0812-3456-789 for Indonesian numbers, unchanged otherwise."""
    if not phone or not phone.startswith("+62"):
        return phone or ""
    n = "0" + phone[3:]
    return "-".join(p for p in (n[:4], n[4:8], n[8:]) if p)


def _draw_qr(pdf, url, x, y, size):
    """Draw the code as vector squares, quiet zone included. (fpdf2 2.7.8 scrambles
    the 1-bit PNG that qrcode produces, and vectors print sharper anyway.)"""
    # Level H survives about 30% damage: bracelets get scratched
    qr = qrcode.QRCode(border=4, error_correction=qrcode.constants.ERROR_CORRECT_H)
    qr.add_data(url)
    qr.make(fit=True)
    rows = qr.get_matrix()
    m = size / len(rows)
    pdf.set_fill_color(255, 255, 255)
    pdf.rect(x, y, size, size, "F")
    pdf.set_fill_color(0, 0, 0)
    for r, row in enumerate(rows):
        c = 0
        while c < len(row):
            if not row[c]:
                c += 1
                continue
            start = c
            while c < len(row) and row[c]:
                c += 1
            pdf.rect(x + start * m, y + r * m, (c - start) * m, m + 0.01, "F")


def generate_sheet_pdf(tag):
    """A4 sheet at real size: wristband, wallet card and stickers for the 3D-printed tag."""
    url = tag_url(tag.token)
    short_url = url.split("://")[-1]
    phone = pretty_phone(tag.contact1_phone)

    pdf = FPDF(orientation="L", unit="mm", format="A4")
    pdf.set_auto_page_break(False)
    pdf.add_page()

    def text(x, y, s, size, style="", color=INK, w=0, align="L"):
        pdf.set_font("Helvetica", style, size)
        pdf.set_text_color(*color)
        pdf.set_xy(x, y)
        pdf.cell(w, size * 0.42, s, align=align)

    def cut_rect(x, y, w, h):
        pdf.set_draw_color(150, 150, 150)
        pdf.set_line_width(0.2)
        pdf.set_dash_pattern(dash=2, gap=1.5)
        pdf.rect(x, y, w, h)
        pdf.set_dash_pattern()

    text(15, 10, "CareMate safety bracelet / Gelang pengaman", 15, "B")
    text(15, 18, "Print at 100% / actual size, not \"fit to page\". Cetak pada skala 100%. "
                 "Then check that this line is exactly 50 mm:", 9, color=GREY)
    pdf.set_draw_color(*INK)
    pdf.set_line_width(0.4)
    pdf.line(190, 20, 240, 20)
    pdf.line(190, 18.5, 190, 21.5)
    pdf.line(240, 18.5, 240, 21.5)

    # 1. Wristband, 250 x 27 mm. The ends stay blank so the overlap never hides the number
    text(15, 29, "1. Wristband / Gelang", 11, "B", TEAL)
    x, y = 15, 36
    cut_rect(x, y, 250, 27)
    text(x + 62, y + 3.5, "SAYA MUNGKIN BUTUH BANTUAN", 12, "B")
    text(x + 62, y + 9.5, "I may need help. Scan or call my family.", 8.5, color=GREY)
    text(x + 62, y + 14.5, phone, 14, "B", TEAL)
    text(x + 62, y + 21, short_url, 8, color=GREY)
    _draw_qr(pdf, url, x + 143, y + 1, 25)
    for tx in (x, x + 200):
        text(tx, y + 11.5, "trim if too long / potong bila kepanjangan", 6.5, color=(150, 150, 150), w=50 if tx > x else 58, align="C")
    text(15, 65.5, "Trim the blank ends to wrist size plus 2 cm. Laminate or cover both sides with clear tape, then close it loosely: one finger must fit.",
         9, color=GREY)

    # 2. Wallet card, 85.6 x 54 mm
    text(15, 78, "2. Wallet card / Kartu dompet", 11, "B", TEAL)
    x, y = 15, 85
    cut_rect(x, y, 85.6, 54)
    text(x + 5, y + 5, "SAYA MUNGKIN", 11, "B")
    text(x + 5, y + 10.5, "BUTUH BANTUAN", 11, "B")
    text(x + 5, y + 18, "I may need help.", 8.5, color=GREY)
    text(x + 5, y + 22.5, "Please scan or call.", 8.5, color=GREY)
    text(x + 5, y + 31, "Keluarga / Family", 8, color=GREY)
    text(x + 5, y + 35.5, phone, 11.5, "B", TEAL)
    text(x + 5, y + 45, short_url, 7.5, color=GREY)
    _draw_qr(pdf, url, x + 46, y + 6, 37)

    # 3. Stickers for the 3D-printed tag recess (26 mm)
    text(120, 78, "3. Stickers for the 3D-printed tag / Stiker", 11, "B", TEAL)
    for i in range(4):
        sx = 120 + i * 31
        cut_rect(sx, 85, 25, 25)
        _draw_qr(pdf, url, sx + 0.3, 85.3, 24.4)
    text(120, 113, "Fits the 26 mm recess. Seal with clear tape or clear resin.", 9, color=GREY)

    text(15, 150, "Before using it / Sebelum dipakai", 11, "B", TEAL)
    notes = [
        "Scan the printed code with two different phones and make a test call.",
        "Never wear it around the neck, and check the skin under it every day.",
        "It does not track location. It helps only when someone nearby scans it or calls.",
        "If the family number changes, update it in CareMate, then print again: the number is also on the band.",
        "If it is lost, turn it off in CareMate and make a new one.",
    ]
    for i, n in enumerate(notes):
        text(15, 158 + i * 6, f"{i + 1}.  {n}", 9.5)

    return bytes(pdf.output())
