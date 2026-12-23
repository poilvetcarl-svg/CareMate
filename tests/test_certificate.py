"""Vaccine certificates: unguessable public link, minimal data, and a QR code that works."""
import re
import zlib
from datetime import date

import pytest
import qrcode

from app import limiter
from models import db, Child, User, VaccinationRecord

PW = "test-only-pass-1"
EMAIL = "cert-owner@test.local"


@pytest.fixture()
def rec_id(app):
    limiter.reset()
    with app.app_context():
        db.create_all()
        u = User.query.filter_by(email=EMAIL).first()
        if not u:
            u = User(email=EMAIL, name="Budi Santoso")
            u.set_password(PW)
            db.session.add(u)
            db.session.commit()
        VaccinationRecord.query.filter_by(user_id=u.id).delete()
        r = VaccinationRecord(user_id=u.id, vaccine_key="influenza", vaccine_name="Influenza Quadri",
                              date_given=date(2026, 3, 14), dose_number=2, clinic_name="Klinik Rahasia")
        db.session.add(r)
        db.session.commit()
        yield r.id
    limiter.reset()


def _download(app, rec_id):
    c = app.test_client()
    c.post("/login", data={"email": EMAIL, "password": PW})
    r = c.get(f"/dashboard/certificate/{rec_id}")
    assert r.status_code == 200 and r.data.startswith(b"%PDF")
    return r.data


def _token(rec_id):
    db.session.expire_all()
    return db.session.get(VaccinationRecord, rec_id).verify_token


def _page_ops(pdf):
    """The page's drawing commands, decompressed."""
    for raw in re.findall(rb"stream\n(.*?)\nendstream", pdf, re.S):
        try:
            text = zlib.decompress(raw).decode("latin-1")
        except zlib.error:
            continue
        if " re f" in text:
            return text
    raise AssertionError("no page content found")


def _drawn_modules(pdf, size):
    """Read the QR squares back from the PDF as a size x size grid of booleans."""
    k = 72 / 25.4
    x0, y0, side = 242 * k, (210 - 82) * k, 42 * k            # where certificate.py puts the code
    black = _page_ops(pdf).split("\n0 g\n")[1]                 # everything after the switch to black
    rects = [tuple(map(float, m)) for m in
             re.findall(r"(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) re f", black)]
    m = side / size
    grid = [[False] * size for _ in range(size)]
    for x, y, w, h in rects:
        if abs(h) > 1.5 * m or not (x0 - 1 <= x <= x0 + side and y0 - side - 1 <= y <= y0 + 1):
            continue
        row, col = round((y0 - y) / m), round((x - x0) / m)
        for c in range(col, col + round(w / m)):
            grid[row][c] = True
    return grid


def test_guessed_ids_reveal_nothing(app, rec_id):
    _download(app, rec_id)
    c = app.test_client()
    for guess in (f"CM-{rec_id:06d}", str(rec_id), f"CM-{rec_id}", "None", "null", "A" * 20, _token(rec_id)[:-1]):
        r = c.get(f"/verify/{guess}")
        page = r.get_data(as_text=True)
        assert r.status_code == 404 and "Record Not Found" in page
        for secret in ("Budi", "B***", "Influenza", "14 March 2026", "Klinik"):
            assert secret not in page


def test_link_shows_only_the_minimum(app, rec_id):
    _download(app, rec_id)
    token = _token(rec_id)
    assert re.fullmatch(r"[2-9A-Z]{20}", token)
    r = app.test_client().get(f"/verify/{token}")
    page = r.get_data(as_text=True)
    assert r.status_code == 200 and "Matching record found" in page
    for shown in ("B*** S***", "Influenza Quadri", "Dose 2", "14 March 2026"):
        assert shown in page
    for hidden in ("Budi", "Santoso", EMAIL, "Klinik Rahasia"):
        assert hidden not in page
    assert "noindex" in r.headers["X-Robots-Tag"] and r.headers["Cache-Control"] == "no-store"


def test_link_stays_the_same_on_every_download(app, rec_id):
    _download(app, rec_id)
    first = _token(rec_id)
    _download(app, rec_id)
    assert _token(rec_id) == first


def test_only_the_owner_can_create_a_link(app, rec_id):
    app.test_client().get(f"/dashboard/certificate/{rec_id}")
    assert _token(rec_id) is None


def test_qr_holds_the_working_public_link(app, rec_id):
    pdf = _download(app, rec_id)
    url = f"https://mycaremate.me/verify/{_token(rec_id)}"
    qr = qrcode.QRCode(border=4, error_correction=qrcode.constants.ERROR_CORRECT_H)
    qr.add_data(url)
    qr.make(fit=True)
    want = qr.get_matrix()
    assert _drawn_modules(pdf, len(want)) == [[bool(v) for v in row] for row in want]
    assert url.split("://")[1] in _page_ops(pdf) and "localhost" not in _page_ops(pdf)
    assert app.test_client().get(url.replace("https://mycaremate.me", "")).status_code == 200


def test_verify_is_rate_limited(app, rec_id):
    c = app.test_client()
    codes = [c.get(f"/verify/GUESS{i}").status_code for i in range(31)]
    assert codes[:30] == [404] * 30 and codes[30] == 429


def test_child_record_shows_the_child_and_claims_nothing(app, rec_id):
    rec = db.session.get(VaccinationRecord, rec_id)
    child = Child(user_id=rec.user_id, name="Putri Ayu", date_of_birth=date(2024, 1, 5))
    db.session.add(child)
    db.session.flush()
    rec.child_id = child.id
    db.session.commit()
    ops = _page_ops(_download(app, rec_id))
    assert "PUTRI AYU" in ops and "BUDI" not in ops
    assert "Verified by" not in ops and "certify" not in ops and "Self-reported" in ops
    page = app.test_client().get(f"/verify/{_token(rec_id)}").get_data(as_text=True)
    assert "P*** A***" in page and "Putri" not in page and "B***" not in page
    c = app.test_client()
    c.post("/login", data={"email": EMAIL, "password": PW})
    for path in ("/dashboard", "/dashboard/history"):
        assert "Influenza Quadri (Putri Ayu)" in c.get(path).get_data(as_text=True)
