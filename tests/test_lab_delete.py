"""Deleting lab results: one value, or a whole test (one date)."""
from datetime import date

import pytest

from models import db, User, LabResult

PW = "test-only-pass-1"


def _user(email):
    u = User.query.filter_by(email=email).first()
    if not u:
        u = User(email=email, name=email.split("@")[0])
        u.set_password(PW)
        db.session.add(u)
        db.session.commit()
    return u


@pytest.fixture()
def setup(app):
    with app.app_context():
        db.create_all()
        me, other = _user("labs-me@test.local"), _user("labs-other@test.local")
        LabResult.query.filter(LabResult.user_id.in_([me.id, other.id])).delete(synchronize_session=False)
        d1, d2 = date(2026, 12, 6), date(2026, 11, 1)
        rows = [LabResult(user_id=me.id, test_name=n, value=v, date_taken=d1) for n, v in (("Hemoglobin", 9.7), ("Hematocrit", 31.2), ("WBC", 33.1))]
        rows.append(LabResult(user_id=me.id, test_name="Glucose", value=90, date_taken=d2))
        rows.append(LabResult(user_id=other.id, test_name="Hemoglobin", value=14, date_taken=d1))
        db.session.add_all(rows)
        db.session.commit()
        return {"me": me.id, "other": other.id, "one": rows[0].id, "others_row": rows[4].id}


def _count(app, uid):
    with app.app_context():
        return LabResult.query.filter_by(user_id=uid).count()


def _login(client):
    client.post("/login", data={"email": "labs-me@test.local", "password": PW})


def test_delete_whole_test(app, client, setup):
    _login(client)
    r = client.post("/labs/delete-test/2026-12-06", data={"next": "/dashboard/records"})
    assert r.status_code == 302 and r.headers["Location"].endswith("/dashboard/records#labs")
    assert _count(app, setup["me"]) == 1          # November test kept
    assert _count(app, setup["other"]) == 1       # someone else's same-date result untouched


def test_delete_one_result(app, client, setup):
    _login(client)
    client.post(f"/labs/delete/{setup['one']}", data={"next": "/dashboard"})
    assert _count(app, setup["me"]) == 3


def test_cannot_delete_someone_elses(app, client, setup):
    _login(client)
    client.post(f"/labs/delete/{setup['others_row']}")
    assert _count(app, setup["other"]) == 1


def test_bad_date_and_outside_next(app, client, setup):
    _login(client)
    r = client.post("/labs/delete-test/not-a-date", data={"next": "https://evil.example"})
    assert r.headers["Location"].endswith("/dashboard#labs")
    assert _count(app, setup["me"]) == 4


def test_needs_login(app, client, setup):
    client.post("/labs/delete-test/2026-12-06")
    assert _count(app, setup["me"]) == 4


def test_dashboard_groups_by_test(app, client, setup):
    _login(client)
    html = client.get("/dashboard").get_data(as_text=True)
    assert html.count("Delete this test") == 2 and "06 Dec 2026" in html
    assert client.get("/dashboard/records").get_data(as_text=True).count("Delete this test") == 2


# ── Lab photo upload is free ──
from models import Event  # noqa: E402


def _photo_events(app, uid, n):
    with app.app_context():
        Event.query.filter_by(name="lab_photo", user_id=uid).delete()
        db.session.add_all([Event(name="lab_photo", user_id=uid) for _ in range(n)])
        db.session.commit()


def test_second_lab_photo_is_not_paywalled(app, client, setup):
    _photo_events(app, setup["me"], 1)
    _login(client)
    r = client.post("/labs/upload", data={})
    assert "/premium" not in r.headers["Location"]


def test_daily_cap_is_fair_use_not_paywall(app, client, setup):
    from app import LAB_PHOTOS_PER_DAY
    _photo_events(app, setup["me"], LAB_PHOTOS_PER_DAY)
    _login(client)
    r = client.post("/labs/upload", data={})
    assert r.headers["Location"].endswith("/dashboard#labs")
    assert "/premium" not in r.headers["Location"]


# ── Follow-up booking from the lab panel ──
from models import Booking, Clinic  # noqa: E402


def test_clinics_offers_lab_review_consult(client):
    html = client.get("/clinics?book=consult:lab_review").get_data(as_text=True)
    assert 'value="consult:lab_review"' in html


def test_book_followup_lab_test(app, client, setup):
    _login(client)
    with app.app_context():
        cid = Clinic.query.first().id
    long_name = "Serum Ferritin " + "x" * 200
    r = client.post("/clinics/book", data={"clinic_id": cid, "vaccine_key": "lab:serum_ferritin" + "y" * 60,
                                           "vaccine_name": long_name, "appointment_date": "2026-12-20T09:00"})
    assert r.status_code == 302
    with app.app_context():
        b = Booking.query.filter_by(user_id=setup["me"]).order_by(Booking.id.desc()).first()
        assert b.vaccine_key.startswith("lab:serum_ferritin") and len(b.vaccine_key) <= 50
        assert b.vaccine_name.startswith("Serum Ferritin") and len(b.vaccine_name) <= 120
