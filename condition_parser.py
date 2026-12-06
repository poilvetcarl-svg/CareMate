"""Turn what a user types under "Other" into condition keys the risk engine understands.

Rules first (English + Bahasa Indonesia synonyms, with simple negation handling), so it works
with no AI key and costs nothing. Anything the rules cannot place is returned as `unmatched`
and can optionally be classified by the AI into the same fixed list of keys, never anything else.
"""
import json
import re

# key -> phrases. Matched as whole words/phrases, case-insensitive.
SYNONYMS = {
    "diabetes": [
        "diabetes", "diabetic", "diabetes mellitus", "dm", "dm tipe 1", "dm tipe 2", "type 1 diabetes",
        "type 2 diabetes", "t1d", "t2d", "kencing manis", "gula darah tinggi", "sakit gula", "penyakit gula",
        "insulin dependent", "pakai insulin",
    ],
    "heart_disease": [
        "heart disease", "heart failure", "coronary", "coronary artery disease", "cad", "chd", "angina",
        "heart attack", "myocardial infarction", "cardiomyopathy", "arrhythmia", "atrial fibrillation", "afib",
        "valve disease", "penyakit jantung", "sakit jantung", "jantung koroner", "gagal jantung",
        "serangan jantung", "aritmia", "kelainan jantung", "jantung bocor", "pasang ring", "stent", "bypass jantung",
    ],
    "lung_disease": [
        "asthma", "asma", "copd", "ppok", "emphysema", "emfisema", "chronic bronchitis", "bronkitis kronis",
        "bronchiectasis", "bronkiektasis", "pulmonary fibrosis", "fibrosis paru", "lung disease",
        "penyakit paru", "paru paru kronis", "sesak napas kronis", "cystic fibrosis",
    ],
    "cancer": [
        "cancer", "kanker", "tumor ganas", "leukemia", "leukaemia", "lymphoma", "limfoma", "myeloma", "mieloma",
        "chemotherapy", "chemo", "kemoterapi", "kemo", "radiotherapy", "radioterapi", "carcinoma", "karsinoma",
    ],
    "hiv": ["hiv", "aids", "odha", "hiv positive", "hiv positif"],
    "kidney_disease": [
        "kidney disease", "chronic kidney disease", "ckd", "renal failure", "kidney failure", "dialysis",
        "hemodialysis", "haemodialysis", "penyakit ginjal", "gagal ginjal", "ginjal kronis", "cuci darah",
        "hemodialisa", "nephrotic syndrome", "sindrom nefrotik",
    ],
    "liver_disease": [
        "liver disease", "cirrhosis", "sirosis", "hepatitis b", "hepatitis c", "hep b", "hep c", "hbv", "hcv",
        "chronic hepatitis", "hepatitis kronis", "fatty liver", "perlemakan hati", "nafld", "masld",
        "penyakit hati", "sakit liver", "penyakit liver", "gangguan hati",
    ],
    "immunocompromised": [
        "immunocompromised", "immunosuppressed", "immunosuppressant", "imunosupresan", "transplant",
        "transplantasi", "organ transplant", "cangkok", "lupus", "sle", "rheumatoid arthritis", "artritis reumatoid",
        "long term steroids", "steroid jangka panjang", "prednisone", "methotrexate", "metotreksat", "biologics",
        "primary immunodeficiency", "imunodefisiensi", "daya tahan tubuh lemah", "imun lemah",
    ],
    "asplenia": [
        "asplenia", "no spleen", "spleen removed", "splenectomy", "splenektomi", "limpa diangkat",
        "tanpa limpa", "sickle cell", "anemia sel sabit", "thalassemia major", "talasemia mayor",
    ],
    "smoking": [
        "smoker", "smoking", "smoke", "cigarettes", "vape", "vaping", "e-cigarette", "rokok", "merokok",
        "perokok", "vapor", "kretek",
    ],
    "obesity": ["obesity", "obese", "obesitas", "kegemukan", "overweight berat", "morbid obesity"],
}

PREGNANCY = ["pregnant", "pregnancy", "hamil", "kehamilan", "mengandung"]

NEGATIONS = {"no", "not", "never", "don", "dont", "doesn", "didn", "without", "tidak", "tak", "bukan", "tanpa", "belum", "nggak", "gak", "ga", "ex", "former", "mantan", "quit", "stopped", "berhenti"}

ALLOWED_KEYS = set(SYNONYMS)


def _norm(text):
    text = (text or "").lower()
    text = re.sub(r"[^\w\s+-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _find(phrase_list, text):
    """Return spans of non-negated matches of any phrase in text."""
    spans = []
    for p in sorted(phrase_list, key=len, reverse=True):
        for m in re.finditer(r"(?<![\w])" + re.escape(p) + r"(?![\w])", text):
            before = text[:m.start()].split()[-3:]
            if any(w in NEGATIONS for w in before):
                continue
            spans.append((m.start(), m.end()))
    return spans


def _mentions(phrase_list, text):
    return any(re.search(r"(?<![\w])" + re.escape(p) + r"(?![\w])", text) for p in phrase_list)


def parse_rules(text):
    """Rule-based pass. Returns dict(matched=[keys], pregnant=bool, unmatched=[phrases])."""
    if not _norm(text):
        return {"matched": [], "pregnant": False, "unmatched": []}
    # Work clause by clause so a "no"/"tidak" only cancels the condition it belongs to
    clauses = re.split(r",|;|/|\n|\.|\band\b|\bdan\b|\bserta\b|\bbut\b|\btapi\b|\btetapi\b|\+", (text or "").lower())
    matched, pregnant, unmatched = [], False, []
    for clause in clauses:
        c = _norm(clause)
        if len(c) < 2:
            continue
        for key, phrases in SYNONYMS.items():
            if key not in matched and _find(phrases, c):
                matched.append(key)
        if _find(PREGNANCY, c):
            pregnant = True
        # mentioned at all (even negated, like "no diabetes") means it is handled, not unknown
        if any(_mentions(ph, c) for ph in SYNONYMS.values()) or _mentions(PREGNANCY, c):
            continue
        if len(c) < 3 or all(w in NEGATIONS or len(w) < 3 for w in c.split()):
            continue
        unmatched.append(c[:60])
    return {"matched": matched, "pregnant": pregnant, "unmatched": unmatched[:5]}


def classify_with_ai(client, phrases, timeout=6):
    """Map leftover phrases to allowed keys with the AI. Returns {phrase: key or None}."""
    if not client or not phrases:
        return {}
    keys = ", ".join(sorted(ALLOWED_KEYS))
    prompt = (
        "Map each health condition a patient typed to ONE of these risk categories used for adult "
        f"vaccine and screening guidelines: {keys}. Use null if none clearly applies (for example "
        "hypertension alone, migraine, allergies, depression). Do not guess. Reply with JSON only, "
        'shaped {"items": [{"text": "...", "key": "diabetes" or null}]}.\n\nConditions: '
        + json.dumps(phrases, ensure_ascii=False)
    )
    try:
        resp = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0,
            max_tokens=300,
            timeout=timeout,
        )
        items = json.loads(resp.choices[0].message.content).get("items", [])
    except Exception:
        return {}
    out = {}
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict):
            continue
        txt, key = str(it.get("text", ""))[:60], it.get("key")
        out[txt] = key if key in ALLOWED_KEYS else None
    return out


def parse_conditions(text, client=None):
    """Full pass: rules, then AI for leftovers. Returns matched keys, pregnancy flag, and unmatched text."""
    res = parse_rules(text)
    if res["unmatched"] and client:
        ai = classify_with_ai(client, res["unmatched"])
        still = []
        for p in res["unmatched"]:
            k = ai.get(p)
            if k and k not in res["matched"]:
                res["matched"].append(k)
            elif not k:
                still.append(p)
        res["unmatched"] = still
    return res
