"""Sign-in returns to the page the user came from, and health checks explain why they apply."""
import pytest

from app import get_recommended_screenings
from models import db, User


@pytest.fixture()
def user(app):
    with app.app_context():
        db.create_all()
        u = User.query.filter_by(email="booker@test.local").first()
        if not u:
            u = User(email="booker@test.local", name="Booker")
            u.set_password("test-only-pass-1")
            db.session.add(u)
            db.session.commit()
    return "booker@test.local"


def _login(client, email, nxt):
    return client.post("/login?next=" + nxt, data={"email": email, "password": "test-only-pass-1"})


def test_login_returns_to_booking_page(client, user):
    r = _login(client, user, "/clinics%3Fbook%3Dcheck%3Acervical_cancer")
    assert r.status_code == 302
    assert r.headers["Location"].endswith("/clinics?book=check:cervical_cancer")


@pytest.mark.parametrize("bad", ["https://evil.example", "//evil.example", "/\\evil.example"])
def test_login_ignores_outside_next(client, user, bad):
    r = _login(client, user, bad)
    assert r.status_code == 302
    assert "evil" not in r.headers["Location"]


def test_screening_reasons_are_personal():
    out = {s["key"]: s for s in get_recommended_screenings({"age": 30, "sex": "female", "conditions": ["diabetes"]})}
    assert "You are 30" in out["cervical_cancer"]["reasons"][0]
    assert "Diabetes" in out["eye_exam_diabetic"]["reasons"][0]
    # Blood pressure already applies from 18, so it must not claim to start "earlier"
    assert "earlier" not in " ".join(out["blood_pressure"]["reasons"])
