"""Safety bracelet: creation, privacy of the public page, ownership and scan alerts."""
import pytest

import safety_tag
from models import db, User, SafetyTag

PW = "test-only-pass-1"
FORM = {"display_name": "Oma <b>Rini</b>", "contact1_name": "Dewi", "contact1_phone": "0812 3456 7890", "consent": "yes"}


@pytest.fixture()
def ids(app):
    with app.app_context():
        db.create_all()
        out = {}
        for k in ("me", "other"):
            email = f"tag-{k}@test.local"
            u = User.query.filter_by(email=email).first()
            if not u:
                u = User(email=email, name=f"Private {k}")
                u.set_password(PW)
                db.session.add(u)
                db.session.commit()
            SafetyTag.query.filter_by(user_id=u.id).delete()
            db.session.commit()
            out[k] = u.id
        return out


def _login(app, who):
    c = app.test_client()
    c.post("/login", data={"email": f"tag-{who}@test.local", "password": PW})
    return c


def _tag(app, uid):
    with app.app_context():
        return SafetyTag.query.filter_by(user_id=uid).first()


@pytest.mark.parametrize("raw,want", [
    ("0812 3456 7890", "+6281234567890"), ("81234567890", "+6281234567890"),
    ("+62 812-3456-7890", "+6281234567890"), ("+62 0812 3456 7890", "+6281234567890"),
    ("0033 6 12 34 56 78", "+33612345678"), ("6281234567890", "+6281234567890"),
    ("12", None), ("", None), ("javascript:1", None)])
def test_clean_phone(raw, want):
    assert safety_tag.clean_phone(raw) == want


def test_create_scan_and_disable(app, ids):
    c = _login(app, "me")
    c.post("/family/bracelet/save", data=FORM)
    tag = _tag(app, ids["me"])
    assert tag and tag.active and tag.contact1_phone == "+6281234567890"

    stranger = app.test_client()
    r = stranger.get(f"/s/{tag.token}")
    page = r.get_data(as_text=True)
    assert r.status_code == 200 and "tel:+6281234567890" in page
    assert "Mohon temani" in page                                   # Bahasa by default
    assert "<b>Rini" not in page                                    # escaped
    assert "Private me" not in page and "tag-me@" not in page       # account stays private
    assert "noindex" in r.headers["X-Robots-Tag"] and r.headers["Cache-Control"] == "no-store"
    assert "Please stay with them" in stranger.get(f"/s/{tag.token}?lang=en").get_data(as_text=True)

    assert stranger.post(f"/api/bracelet/{tag.token}/scan").status_code == 200
    first = _tag(app, ids["me"]).last_scan_at
    stranger.post(f"/api/bracelet/{tag.token}/scan")
    assert first and _tag(app, ids["me"]).last_scan_at == first     # throttled

    c.post(f"/family/bracelet/{tag.id}/toggle")
    r = stranger.get(f"/s/{tag.token}")
    assert r.status_code == 404 and "81234567890" not in r.get_data(as_text=True)


def test_needs_consent_and_valid_phone(app, ids):
    c = _login(app, "me")
    c.post("/family/bracelet/save", data={**FORM, "consent": ""})
    c.post("/family/bracelet/save", data={**FORM, "contact1_phone": "12"})
    c.post("/family/bracelet/save", data={**FORM, "contact2_phone": "abc"})
    assert _tag(app, ids["me"]) is None


def test_other_users_cannot_touch_it(app, ids):
    _login(app, "me").post("/family/bracelet/save", data=FORM)
    tag = _tag(app, ids["me"])
    o = _login(app, "other")
    assert o.get(f"/family/bracelet/{tag.id}/print.pdf").status_code == 404
    assert o.post(f"/family/bracelet/{tag.id}/delete").status_code == 404
    assert o.post(f"/family/bracelet/{tag.id}/toggle").status_code == 404
    assert o.post("/family/bracelet/save", data={**FORM, "tag_id": tag.id, "display_name": "X"}).status_code == 404
    assert _tag(app, ids["me"]).display_name == FORM["display_name"]


def test_pdf(app, ids):
    c = _login(app, "me")
    c.post("/family/bracelet/save", data=FORM)
    r = c.get(f"/family/bracelet/{_tag(app, ids['me']).id}/print.pdf")
    assert r.status_code == 200 and r.data.startswith(b"%PDF")
