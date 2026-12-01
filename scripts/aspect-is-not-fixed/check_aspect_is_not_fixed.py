"""Compare the explorer's data with the released files.

    python3 scripts/aspect-is-not-fixed/check_aspect_is_not_fixed.py <checkout of aspect-is-not-fixed>
"""

import csv
import json
import sys
from pathlib import Path

src = Path(sys.argv[1])
d = json.loads((Path(__file__).resolve().parents[2] / "public" / "data" / "aspect-is-not-fixed" / "data.json").read_text())
read = lambda p: list(csv.DictReader((src / p).open(encoding="utf-8-sig")))
text = [s["t"] for s in d["sentences"]]
cloze, overlap = read("data/data-cloze.csv"), [r for r in read("data/data-proportion.csv") if r["verb_type"] != "calibration"]
similarity = [r for r in read("data/data-similarity.csv") if r["verb_type"] != "calibration"]
measures = {r["sentence"]: r for r in read("metadata/cache/sentence_measures.csv")}

bad = 0
for s in d["sentences"]:
    for p in ("in", "for"):
        for unit, n in zip(d["units"], s["cloze"][p]):
            bad += n != sum(r["sentence"] == s["t"] and r["preposition"] == p and r["duration"] == unit for r in cloze)
        got = s["overlap"].get(p, [None, [0] * 5])[1]
        for k, n in enumerate(got):
            bad += n != sum(r["sentence"] == s["t"] and r["preposition"] == p and r["response"] == str(k) for r in overlap)
    m = measures[s["t"]]
    bad += any(abs(x - float(m[k])) > 5e-5 for x, k in zip(s["m"], ("cloze", "overlap_in", "overlap_for")))
for r in read("metadata/cache/pair_measures.csv"):
    i, j = text.index(r["sentence1"]), text.index(r["sentence2"])
    got = [p for p in d["pairs"] if p[0] == i and p[1] == j]
    want = sorted(int(x["response"]) for x in similarity if x["sentence1"] == r["sentence1"] and x["sentence2"] == r["sentence2"])
    keys = ("aspect_match", "match_cloze", "match_overlap_in", "match_overlap_for", "p_same_sense")
    bad += len(got) != 1 or got[0][7] != want or any(abs(a - float(r[k])) > 5e-5 for a, k in zip(got[0][2:7], keys))
print(f"{len(text)} sentences and {len(d['pairs'])} pairs checked, {bad} differences")
sys.exit(bad > 0)
