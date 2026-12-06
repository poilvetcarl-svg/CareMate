"""PHQ-4 mood and anxiety check in the assessment."""
import pytest

BASE = {"age": 35, "sex": "female", "conditions": [], "vaccinated_recently": "yes", "travel_regions": []}


def _post(client, answers):
    return client.post("/api/recommend", json={**BASE, "mind_answers": answers})


def test_skipped_returns_no_mind(client):
    d = client.post("/api/recommend", json=BASE).get_json()
    assert d["mind"] is None
    assert not any(s["key"] == "mental_health" for s in d["screenings"])


def test_low_scores_are_normal(client):
    d = _post(client, [0, 1, 1, 0]).get_json()
    m = d["mind"]
    assert (m["anxiety"], m["mood"], m["total"], m["level"], m["positive"]) == (1, 1, 2, "normal", False)
    assert not any(s["key"] == "mental_health" for s in d["screenings"])
    assert not any(f["factor"].startswith("Mood and anxiety") for f in d["risk"]["factors"])


def test_positive_depression_adds_check_and_factor(client):
    plain = client.post("/api/recommend", json=BASE).get_json()
    d = _post(client, [0, 1, 2, 2]).get_json()
    m = d["mind"]
    assert m["dep_positive"] and not m["anx_positive"] and m["level"] == "mild"
    check = next(s for s in d["screenings"] if s["key"] == "mental_health")
    assert "low mood" in check["reasons"][0]
    factor = next(f for f in d["risk"]["factors"] if f["factor"].startswith("Mood and anxiety"))
    assert factor["points"] == 0
    # The mood screen never changes the prevention score
    assert d["risk"]["prevention_score"] == plain["risk"]["prevention_score"]


def test_severe_level(client):
    m = _post(client, [3, 3, 3, 3]).get_json()["mind"]
    assert m["total"] == 12 and m["level"] == "severe"


@pytest.mark.parametrize("bad", [[1, 2, 3], [0, 0, 0, 4], ["1", 0, 0, 0], [True, 0, 0, 0], "0000"])
def test_invalid_answers_rejected(client, bad):
    assert _post(client, bad).status_code == 400


def _full(client, phq9, gad7):
    return client.post("/api/mind/full", json={"phq9": phq9, "gad7": gad7})


def test_full_check_levels(client):
    d = _full(client, [1] * 9 + [], [2] * 7).get_json()
    assert d["phq9"] == 9 and d["phq9_level"] == "mild"
    assert d["gad7"] == 14 and d["gad7_level"] == "moderate"
    assert d["see_soon"] and not d["psychiatrist"]
    assert d["self_harm"] is True  # item 9 answered 1


def test_full_check_no_self_harm_and_severe(client):
    d = _full(client, [3, 3, 3, 3, 3, 3, 3, 3, 0], [3] * 7).get_json()
    assert d["self_harm"] is False
    assert d["phq9"] == 24 and d["phq9_level"] == "severe"
    assert d["gad7_level"] == "severe" and d["psychiatrist"]


@pytest.mark.parametrize("phq9,gad7", [([0] * 8, [0] * 7), ([0] * 9, [0] * 6), ([0] * 8 + [4], [0] * 7), (None, [0] * 7)])
def test_full_check_invalid(client, phq9, gad7):
    assert _full(client, phq9, gad7).status_code == 400


def test_clinics_psych_mode(client):
    html = client.get("/clinics?book=check:mental_health").get_data(as_text=True)
    assert 'id="psychFree"' in html and "Puskesmas Kec. Cilandak" in html
    assert html.count('data-psych="true"') == 3
