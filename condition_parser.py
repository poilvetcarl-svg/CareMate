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


# Common conditions that do not change vaccine/screening categories, still recognised and named
# so the user sees we understood them (works without the AI). name_en, name_id, phrases.
NOTED = [
    ("Hypertension", "Hipertensi", ["hypertension", "high blood pressure", "hipertensi", "darah tinggi", "tekanan darah tinggi"]),
    ("High cholesterol", "Kolesterol tinggi", ["high cholesterol", "hypercholesterolemia", "dyslipidemia", "kolesterol tinggi", "kolesterol", "dislipidemia"]),
    ("Stroke", "Stroke", ["stroke", "strok"]),
    ("Thyroid disease", "Penyakit tiroid", ["thyroid", "hypothyroidism", "hyperthyroidism", "hashimoto", "graves", "tiroid", "hipotiroid", "hipertiroid", "gondok"]),
    ("Gout / high uric acid", "Asam urat", ["gout", "uric acid", "asam urat", "encok"]),
    ("Migraine", "Migrain", ["migraine", "migrain", "sakit kepala sebelah"]),
    ("Epilepsy", "Epilepsi", ["epilepsy", "seizures", "epilepsi", "ayan", "kejang"]),
    ("Depression", "Depresi", ["depression", "depressed", "depresi"]),
    ("Anxiety", "Kecemasan", ["anxiety", "panic attacks", "cemas", "kecemasan", "gangguan panik"]),
    ("Bipolar disorder", "Gangguan bipolar", ["bipolar"]),
    ("GERD / gastritis", "GERD / maag", ["gerd", "acid reflux", "gastritis", "maag", "asam lambung"]),
    ("Allergies", "Alergi", ["allergy", "allergies", "alergi"]),
    ("Eczema", "Eksim", ["eczema", "atopic dermatitis", "eksim", "dermatitis atopik"]),
    ("Psoriasis", "Psoriasis", ["psoriasis"]),
    ("PCOS", "PCOS", ["pcos", "polycystic ovary", "ovarium polikistik"]),
    ("Anemia", "Anemia", ["anemia", "anaemia", "kurang darah"]),
    ("Prediabetes", "Prediabetes", ["prediabetes", "pre-diabetes", "pradiabetes"]),
    ("Osteoporosis", "Osteoporosis", ["osteoporosis", "pengeroposan tulang"]),
    ("Arthritis", "Radang sendi", ["osteoarthritis", "arthritis", "radang sendi"]),
    ("Sleep apnea", "Sleep apnea", ["sleep apnea", "sleep apnoea", "osa", "mendengkur berat"]),
    ("Tuberculosis (history)", "TBC (riwayat)", ["tuberculosis", "tb", "tbc", "flek paru"]),
    ("MEN1 (Multiple Endocrine Neoplasia type 1)", "MEN1 (Neoplasia Endokrin Multipel tipe 1)", ["men1", "men 1", "men type 1", "multiple endocrine neoplasia", "neoplasia endokrin multipel"]),
    ("Down syndrome", "Sindrom Down", ["down syndrome", "sindrom down"]),
    ("Autoimmune disease", "Penyakit autoimun", ["autoimmune", "autoimun"]),
]


def parse_rules(text):
    """Rule-based pass. Returns matched keys, pregnancy flag, noted conditions, and unrecognised phrases."""
    if not _norm(text):
        return {"matched": [], "pregnant": False, "noted": [], "unmatched": []}
    # Work clause by clause so a "no"/"tidak" only cancels the condition it belongs to
    clauses = re.split(r",|;|/|\n|\.|\band\b|\bdan\b|\bserta\b|\bbut\b|\btapi\b|\btetapi\b|\+", (text or "").lower())
    matched, pregnant, noted, unmatched = [], False, [], []
    for clause in clauses:
        c = _norm(clause)
        if len(c) < 2:
            continue
        for key, phrases in SYNONYMS.items():
            if key not in matched and _find(phrases, c):
                matched.append(key)
        if _find(PREGNANCY, c):
            pregnant = True
        hit_noted = False
        for name, name_id, phrases in NOTED:
            if _mentions(phrases, c):
                hit_noted = True
                if _find(phrases, c) and not any(n["name"] == name for n in noted):
                    noted.append({"text": c[:60], "name": name, "name_id": name_id})
        # mentioned at all (even negated, like "no diabetes") means it is handled, not unknown
        if hit_noted or any(_mentions(ph, c) for ph in SYNONYMS.values()) or _mentions(PREGNANCY, c):
            continue
        if len(c) < 3 or all(w in NEGATIONS or len(w) < 3 for w in c.split()):
            continue
        unmatched.append(c[:60])
    return {"matched": matched, "pregnant": pregnant, "noted": noted, "unmatched": unmatched[:5]}


_AI_CACHE = {}


def classify_with_ai(client, phrases, timeout=8):
    """Identify any medical condition in each phrase (typos and Indonesian included) and, only when a
    guideline category clearly applies, map it to one of the allowed keys.
    Returns {phrase: {"name", "name_id", "key", "is_condition"}}."""
    if not client or not phrases:
        return {}
    cache_key = tuple(phrases)
    if cache_key in _AI_CACHE:
        return _AI_CACHE[cache_key]
    keys = ", ".join(sorted(ALLOWED_KEYS))
    prompt = (
        "A patient in Indonesia typed these health conditions (English or Bahasa Indonesia, possibly "
        "misspelled, abbreviated or with letters swapped, for example 'nem 1' for MEN1). For each item: "
        "identify the medical condition and give its standard English name and Indonesian name. "
        f"Then set key to ONE of these vaccine/screening risk categories only if it clearly belongs: {keys}. "
        "Otherwise key is null (for example hypertension, migraine, MEN1, thyroid disease). "
        "If an item is not a medical condition at all, set is_condition false. Never invent a diagnosis "
        "that is not in the text. Reply with JSON only: "
        '{"items": [{"text": "<exactly as given>", "is_condition": true, "name": "...", "name_id": "...", "key": null}]}'
        "\n\nItems: " + json.dumps(phrases, ensure_ascii=False)
    )
    try:
        resp = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0,
            max_tokens=500,
            timeout=timeout,
        )
        items = json.loads(resp.choices[0].message.content).get("items", [])
    except Exception:
        return {}
    out = {}
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict):
            continue
        txt = str(it.get("text", ""))[:60]
        key = it.get("key")
        out[txt] = {
            "is_condition": bool(it.get("is_condition")),
            "name": str(it.get("name") or "")[:80],
            "name_id": str(it.get("name_id") or it.get("name") or "")[:80],
            "key": key if key in ALLOWED_KEYS else None,
        }
    if len(_AI_CACHE) > 500:
        _AI_CACHE.clear()
    _AI_CACHE[cache_key] = out
    return out


def parse_conditions(text, client=None):
    """Full pass: rules, then the AI for anything the rules could not name."""
    res = parse_rules(text)
    if res["unmatched"] and client:
        ai = classify_with_ai(client, res["unmatched"])
        still = []
        for p in res["unmatched"]:
            r = ai.get(p)
            if r and r["is_condition"] and r["name"]:
                if r["key"] and r["key"] not in res["matched"]:
                    res["matched"].append(r["key"])
                if not r["key"]:
                    res["noted"].append({"text": p, "name": r["name"], "name_id": r["name_id"]})
            else:
                still.append(p)
        res["unmatched"] = still
    return res
