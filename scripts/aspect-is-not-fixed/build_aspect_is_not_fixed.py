"""Derive the explorer's data for aspect-is-not-fixed from the released files.

    python3 scripts/aspect-is-not-fixed/build_aspect_is_not_fixed.py <checkout of aspect-is-not-fixed>

The script writes public/data/aspect-is-not-fixed/data.json. It holds the responses to each
sentence and pair as counts and ratings, without participants, and the measures
of Section 4 of the paper. scripts/aspect-is-not-fixed/export_models.R writes the model summaries.
"""

import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "aspect-is-not-fixed" / "data.json"

# Table 1 of the paper, as (manner, result) pairs.
CLASSES = [
    ("Cleaning", [("wipe", "clear"), ("scrub", "clean")]),
    ("Contact caused change",
     [("hit", "break"), ("jab", "shatter"), ("bump", "chip"), ("kick", "split")]),
    ("Contact caused motion",
     [("push", "open"), ("pull", "close"), ("pound", "fold")]),
    ("Violence", [("stab", "kill"), ("shoot", "murder"), ("fight", "destroy")]),
    ("Moving liquid", [("wash", "empty"), ("pour", "fill")]),
    ("Moving substance", [("smear", "cover"), ("shake", "combine")]),
    ("Deliberating",
     [("consider", "conclude"), ("investigate", "discover"),
      ("ponder", "decide"), ("debate", "prove")]),
]
UNITS = ["milliseconds", "seconds", "minutes", "hours", "days", "weeks",
         "months", "years", "decades", "centuries", "millenia"]
KINDS = ["contentful", "bleached", "templatic"]


def rows(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def sense(label: str) -> tuple[str, str]:
    """'hit.01: strike;' -> ('hit.01', 'strike')."""
    name, _, gloss = label.partition(":")
    return name.strip(), gloss.strip().rstrip(";").strip()


def num(value: str) -> float:
    return round(float(value), 4)


def main() -> None:
    src = Path(sys.argv[1])
    data, cache = src / "data", src / "metadata" / "cache"

    verb_rows = {r["verb"]: r for r in rows(data / "manner-result-verbs.csv")}
    listed = [v for _, pairs in CLASSES for pair in pairs for v in pair]
    assert sorted(listed) == sorted(verb_rows)

    verbs: dict[str, dict] = {v: {"type": verb_rows[v]["verb_type"],
                                  "past": verb_rows[v]["verb_past"], "senses": []}
                              for v in listed}
    sentences: dict[str, dict] = {}
    for r in rows(data / "manner-result-sentences.csv"):
        name, gloss = sense(r["propbank_sense"])
        known = verbs[r["verb"]]["senses"]
        if [name, gloss] not in known:
            known.append([name, gloss])
        for kind in KINDS:
            text = r[f"sentence_{kind}_episodic"]
            s = sentences.setdefault(text, {"t": text, "v": r["verb"], "g": kind,
                                            "from": []})
            s["from"].append([name, r["concreteness"]])

    for r in rows(cache / "sentence_measures.csv"):
        s = sentences[r["sentence"]]
        assert s["v"] == r["verb"] and s["g"] == r["generality"]
        s["m"] = [num(r["cloze"]), num(r["overlap_in"]), num(r["overlap_for"])]
        s["unit"] = r["eval_time_unit"]
    assert len(sentences) == 312 and all("m" in s for s in sentences.values())

    for s in sentences.values():
        s["from"] = [list(x) for x in dict.fromkeys(map(tuple, s["from"]))]
        if s["g"] == "contentful":
            assert len(s["from"]) == 1

    weights = defaultdict(list)
    for r in rows(cache / "sense_weights.csv"):
        if r["fit"] == "proportion" and sentences[r["sentence"]]["g"] != "contentful":
            weights[r["sentence"]].append(
                [r["roleset"], r["concreteness"], round(float(r["mean"]), 3)])
    for text, w in weights.items():
        sentences[text]["w"] = w

    cloze: dict[str, dict] = defaultdict(lambda: {"in": Counter(), "for": Counter()})
    n_cloze, people = 0, defaultdict(set)
    for r in rows(data / "data-cloze.csv"):
        assert r["clause_type"] == "episodic"
        cloze[r["sentence"]][r["preposition"]][r["duration"]] += 1
        people["cloze"].add(r["participant"])
        n_cloze += 1
    overlap: dict[tuple, Counter] = defaultdict(Counter)
    modifier: dict[tuple, str] = {}
    n_overlap = 0
    for r in rows(data / "data-proportion.csv"):
        if r["verb_type"] == "calibration":
            continue
        key = (r["sentence"], r["preposition"])
        unit = r["duration"]
        if r["numeral"] == "1":
            unit = {"centuries": "century", "millenia": "millennium"}.get(unit, unit[:-1])
        shown = f"{r['numeral']} {unit}"
        assert modifier.setdefault(key, shown) == shown, (key, shown, modifier[key])
        overlap[key][int(r["response"])] += 1
        people["proportion"].add(r["participant"])
        n_overlap += 1
    for text, s in sentences.items():
        s["cloze"] = {p: [cloze[text][p][u] for u in UNITS] for p in ("in", "for")}
        s["overlap"] = {p: [modifier[text, p], [overlap[text, p][k] for k in range(5)]]
                        for p in ("in", "for") if (text, p) in modifier}

    order = {v: i for i, v in enumerate(listed)}
    final = sorted(sentences.values(),
                   key=lambda s: (order[s["v"]], KINDS.index(s["g"]),
                                  [x[0] for x in verbs[s["v"]]["senses"]].index(s["from"][0][0]),
                                  s["from"][0][1] == "abstract"))
    ids = {s["t"]: i for i, s in enumerate(final)}

    ratings = defaultdict(list)
    for r in rows(data / "data-similarity.csv"):
        if r["verb_type"] != "calibration":
            ratings[r["sentence1"], r["sentence2"]].append(int(r["response"]))
            people["similarity"].add(r["participant"])
    pairs = [[ids[r["sentence1"]], ids[r["sentence2"]],
              *(num(r[k]) for k in ("aspect_match", "match_cloze", "match_overlap_in",
                                    "match_overlap_for", "p_same_sense")),
              sorted(ratings[r["sentence1"], r["sentence2"]])]
             for r in rows(cache / "pair_measures.csv")]
    assert len(pairs) == 750 == len(ratings)

    OUT.write_text(json.dumps({
        "classes": [{"name": n, "pairs": p} for n, p in CLASSES],
        "units": UNITS, "verbs": verbs, "sentences": final, "pairs": pairs,
        "trials": {"cloze": n_cloze, "proportion": n_overlap,
                   "similarity": sum(map(len, ratings.values()))},
        "participants": {k: len(v) for k, v in people.items()},
    }, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{OUT.name}: {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
