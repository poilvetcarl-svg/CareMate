"""Missing-person alert: creation, public page, sightings, closing erases everything."""
import base64
from datetime import datetime, timedelta

import pytest

from app import limiter
from models import db, User, SafetyTag, MissingAlert, Sighting

PW = "test-only-pass-1"
JPEG = b"\xff\xd8\xff\xe0 fake jpeg"
FORM = {"display_name": "Oma <b>Rini</b>", "last_place": "Pasar Santa", "last_seen_at": "2026-12-23T09:30",
        "description": "Daster biru", "contact_name": "Dewi", "contact_phone": "0812 3456 7890", "consent": "yes",
        "photo": "data:image/jpeg;base64," + base64.b64encode(JPEG).decode()}


@pytest.fixture()
def ids(app):
    limiter.reset()
    with app.app_context():
        db.create_all()
        out = {}
        for k in ("me", "other"):
            email = f"missing-{k}@test.local"
            u = User.query.filter_by(email=email).first()
            if not u:
                u = User(email=email, name=f"Private {k}")
                u.set_password(PW)
                db.session.add(u)
                db.session.commit()
            for a in MissingAlert.query.filter_by(user_id=u.id).all():
                db.session.delete(a)
            SafetyTag.query.filter_by(user_id=u.id).delete()
            db.session.commit()
            out[k] = u.id
    # No app context stays open: Flask-Login caches the user in it, which would hide permission bugs
    yield out
    limiter.reset()


def _login(app, who):
    c = app.test_client()
    c.post("/login", data={"email": f"missing-{who}@test.local", "password": PW})
    return c


def _alert(app, uid):
    with app.app_context():
        a = MissingAlert.query.filter_by(user_id=uid).order_by(MissingAlert.id.desc()).first()
        if a:
            a.notes = [s.note for s in a.sightings]
        return a


def _expire(app, uid, ago):
    with app.app_context():
        MissingAlert.query.filter_by(user_id=uid).update({"expires_at": datetime.utcnow() - ago})
        db.session.commit()


def _start(app, ids, **over):
    c = _login(app, "me")
    c.post("/family/missing/start", data={**FORM, **over})
    return c, _alert(app, ids["me"])


def test_public_page(app, ids):
    _, a = _start(app, ids)
    s = app.test_client()
    r = s.get(f"/cari/{a.token}")
    page = r.get_data(as_text=True)
    assert r.status_code == 200 and "Tolong cari" in page and "tel:+6281234567890" in page
    assert "Pasar Santa, 23/12/2026 09:30" in page and "Daster biru" in page
    assert "<b>Rini" not in page and "Private me" not in page and "missing-me@" not in page
    assert f'og:image" content="https://mycaremate.me/cari/{a.token}/photo.jpg' in page
    assert "noindex" in r.headers["X-Robots-Tag"] and r.headers["Cache-Control"] == "no-store"
    assert s.get(f"/cari/{a.token}/photo.jpg").data == JPEG
    assert "Please help find" in s.get(f"/cari/{a.token}?lang=en").get_data(as_text=True)
    assert s.get(f"/cari/{a.id}").status_code == 404


def test_required_fields_and_bad_photo(app, ids):
    for bad in ({"consent": ""}, {"contact_phone": "12"}, {"last_place": " "}, {"display_name": ""}):
        assert _start(app, ids, **bad)[1] is None
    _, a = _start(app, ids, photo="data:image/jpeg;base64," + base64.b64encode(b"<svg>").decode(), last_seen_at="x")
    assert a.photo is None and a.last_seen_at is None and a.is_public      # never block the alert itself


def test_large_photo_is_accepted(app, ids):
    data = base64.b64encode(JPEG + b"x" * 210_000).decode()
    assert _start(app, ids, photo="data:image/jpeg;base64," + data)[1].photo == data


def test_sightings_reach_only_the_family(app, ids):
    c, a = _start(app, ids)
    s = app.test_client()
    url = f"/api/cari/{a.token}/sighting"
    assert s.post(url, json={"lat": -6.24, "lng": 106.8, "note": "Depan <i>warung</i>", "phone": "0811 2222 3333"}).status_code == 200
    assert s.post(url, json={}).status_code == 400
    assert s.post(url, json={"lat": "nan", "lng": 500}).status_code == 400
    assert s.post(url, json=[1]).status_code == 400
    page = c.get("/family/missing").get_data(as_text=True)
    assert "q=-6.240000,106.800000" in page and "tel:+6281122223333" in page and "<i>warung" not in page
    assert "warung" not in s.get(f"/cari/{a.token}").get_data(as_text=True)
    assert c.get("/family/missing/count").get_json()["last"] > 0
    assert _login(app, "other").get("/family/missing/count").get_json()["last"] == 0


def test_found_erases_everything(app, ids):
    c, a = _start(app, ids)
    token, aid = a.token, a.id
    s = app.test_client()
    s.post(f"/api/cari/{token}/sighting", json={"note": "di taman"})
    c.post(f"/family/missing/{aid}/found")
    r = s.get(f"/cari/{token}")
    page = r.get_data(as_text=True)
    assert r.status_code == 410 and "sudah selesai" in page
    assert "Rini" not in page and "81234567890" not in page
    assert s.get(f"/cari/{token}/photo.jpg").status_code == 404
    assert s.post(f"/api/cari/{token}/sighting", json={"note": "x"}).status_code == 404
    a = _alert(app, ids["me"])
    assert not any((a.display_name, a.photo, a.contact_phone, a.last_place, a.description, a.last_seen_at))
    with app.app_context():
        assert Sighting.query.filter_by(alert_id=aid).count() == 0


def test_expiry_hides_and_renew_restores(app, ids):
    c, a = _start(app, ids)
    _expire(app, ids["me"], timedelta(minutes=1))
    s = app.test_client()
    r = s.get(f"/cari/{a.token}")
    assert r.status_code == 410 and "Rini" not in r.get_data(as_text=True)
    assert "81234567890" not in r.get_data(as_text=True) and "sudah selesai" not in r.get_data(as_text=True)
    assert "Masih hilang" in c.get("/family/missing?lang=id").get_data(as_text=True)
    c.post(f"/family/missing/{a.id}/renew")
    assert s.get(f"/cari/{a.token}").status_code == 200


def test_other_users_cannot_touch_it(app, ids):
    _, a = _start(app, ids)
    o = _login(app, "other")
    assert o.post(f"/family/missing/{a.id}/found").status_code == 404
    assert o.post(f"/family/missing/{a.id}/renew").status_code == 404
    assert _alert(app, ids["me"]).active
    assert app.test_client().get("/family/missing").status_code == 302


def test_bracelet_scan_joins_the_alert(app, ids):
    tag = SafetyTag(user_id=ids["me"], token="MISSTAG234", display_name="Oma Rini", contact1_name="Dewi",
                    contact1_phone="+6281234567890", consent_at=datetime.utcnow())
    with app.app_context():
        db.session.add(tag)
        db.session.commit()
        tag_id = tag.id
    c = _login(app, "me")
    assert 'value="0812-3456-7890"' in c.get(f"/family/missing?tag={tag_id}").get_data(as_text=True)
    c.post("/family/missing/start", data={**FORM, "tag_id": tag_id})
    app.test_client().post("/api/bracelet/MISSTAG234/scan")
    assert _alert(app, ids["me"]).notes == ["Gelang dipindai / Bracelet scanned"]
    c.post(f"/family/bracelet/{tag_id}/delete")              # must not be blocked by the alert
    assert _alert(app, ids["me"]).active


def test_cron_erases_abandoned_alerts(app, ids, monkeypatch):
    monkeypatch.setenv("CRON_SECRET", "test-cron")
    _, a = _start(app, ids)
    _expire(app, ids["me"], timedelta(days=31))
    assert app.test_client().get("/api/cron/lifecycle", headers={"Authorization": "Bearer test-cron"}).status_code == 200
    a = _alert(app, ids["me"])
    assert not a.active and a.photo is None
