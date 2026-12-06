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


def test_named_but_not_scored():
    r = parse_rules("asma dan hipertensi, men1")
    assert r["matched"] == ["lung_disease"] and r["unmatched"] == []
    assert [n["name"] for n in r["noted"]] == ["Hypertension", "MEN1 (Multiple Endocrine Neoplasia type 1)"]


def test_negated_noted_condition_ignored():
    r = parse_rules("tidak ada migrain")
    assert r["noted"] == [] and r["unmatched"] == []


def test_unknown_text_kept():
    assert parse_rules("asdfgh")["unmatched"] == ["asdfgh"]


class _FakeAI:
    """Stands in for the OpenAI client: names 'nem 1' as MEN1, rejects gibberish."""
    class chat:
        class completions:
            @staticmethod
            def create(**kw):
                import json, types
                items = [{"text": "nem 1", "is_condition": True, "name": "MEN1", "name_id": "MEN1", "key": None},
                         {"text": "diabtes", "is_condition": True, "name": "Diabetes", "name_id": "Diabetes", "key": "diabetes"},
                         {"text": "qwerty", "is_condition": False, "name": "", "name_id": "", "key": None}]
                msg = types.SimpleNamespace(content=json.dumps({"items": items}))
                return types.SimpleNamespace(choices=[types.SimpleNamespace(message=msg)])


def test_ai_names_typos_and_keeps_keys_safe():
    from condition_parser import parse_conditions
    r = parse_conditions("nem 1, diabtes, qwerty", _FakeAI())
    assert r["matched"] == ["diabetes"]
    assert [n["name"] for n in r["noted"]] == ["MEN1"]
    assert r["unmatched"] == ["qwerty"]


def test_pregnancy_flag():
    assert parse_rules("saya sedang hamil")["pregnant"] is True


def test_recommend_uses_other_text(client):
    base = {"age": 40, "sex": "male", "conditions": [], "vaccinated_recently": "yes", "travel_regions": []}
    plain = client.post("/api/recommend", json=base).get_json()
    other = client.post("/api/recommend", json={**base, "conditions_other": "kencing manis, migraine"}).get_json()
    assert other["risk"]["prevention_score"] < plain["risk"]["prevention_score"]
    labels = [f["factor"] for f in other["risk"]["factors"]]
    assert "Diabetes" in labels and "Also reported: Migraine" in labels
    assert other["conditions_other"]["matched"][0]["key"] == "diabetes"


def test_other_text_too_long(client):
    r = client.post("/api/recommend", json={"age": 40, "conditions": [], "conditions_other": "x" * 301})
    assert r.status_code == 400


def test_parse_api(client):
    d = client.post("/api/conditions/parse", json={"text": "gagal ginjal"}).get_json()
    assert d["matched"][0]["key"] == "kidney_disease"
