"""Free-text "Other" conditions are recognised (EN + ID), negations respected, and they change the assessment."""
import pytest

from condition_parser import parse_rules


@pytest.mark.parametrize("text,keys", [
    ("kencing manis, cuci darah", {"diabetes", "kidney_disease"}),
    ("asma", {"lung_disease"}),
    ("hepatitis B carrier", {"liver_disease"}),
    ("lupus on methotrexate", {"immunocompromised"}),
    ("HIV/AIDS", {"hiv"}),
    ("tidak merokok, gagal jantung", {"heart_disease"}),
    ("no diabetes but I smoke", {"smoking"}),
    ("ex smoker", set()),
    ("I don't smoke", set()),
])
def test_rules(text, keys):
    assert set(parse_rules(text)["matched"]) == keys


def test_unknown_kept_for_doctor():
    r = parse_rules("asma dan hipertensi")
    assert r["matched"] == ["lung_disease"] and r["unmatched"] == ["hipertensi"]


def test_pregnancy_flag():
    assert parse_rules("saya sedang hamil")["pregnant"] is True


def test_recommend_uses_other_text(client):
    base = {"age": 40, "sex": "male", "conditions": [], "vaccinated_recently": "yes", "travel_regions": []}
    plain = client.post("/api/recommend", json=base).get_json()
    other = client.post("/api/recommend", json={**base, "conditions_other": "kencing manis, migraine"}).get_json()
    assert other["risk"]["prevention_score"] < plain["risk"]["prevention_score"]
    labels = [f["factor"] for f in other["risk"]["factors"]]
    assert "Diabetes" in labels and "Also reported: migraine" in labels
    assert other["conditions_other"]["matched"][0]["key"] == "diabetes"


def test_other_text_too_long(client):
    r = client.post("/api/recommend", json={"age": 40, "conditions": [], "conditions_other": "x" * 301})
    assert r.status_code == 400


def test_parse_api(client):
    d = client.post("/api/conditions/parse", json={"text": "gagal ginjal"}).get_json()
    assert d["matched"][0]["key"] == "kidney_disease"
