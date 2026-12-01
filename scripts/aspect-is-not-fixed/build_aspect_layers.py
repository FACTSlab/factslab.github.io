"""Project the released Layers expressions and annotations into explorer rows."""

import argparse
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[2] / "public" / "data"
OUTPUT = ROOT / "aspect-is-not-fixed" / "layers.json"
LEGACY = ROOT / "aspect-is-not-fixed" / "data.json"
LABELS = ("cloze-logit", "overlap-in-logit", "overlap-for-logit")


def records(path, collection):
    with path.open(encoding="utf-8") as source:
        for line in source:
            row = json.loads(line)
            if row["value"].get("$type") != collection:
                raise ValueError(f"{row['uri']} has an unexpected collection")
            if not row["uri"].startswith("at://did:"):
                raise ValueError(f"{row['uri']} is not a persistent record identifier")
            yield row


def by_key(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate record or feature: {key}")
        result[key] = value
    return result


def features(value):
    return by_key((field["key"], field["value"]) for field in value["features"]["entries"])


def project(directory):
    expressions = records(directory / "corpus-sentences.jsonl", "pub.layers.expression.expression")
    measures = records(directory / "annotations-sentence-measures.jsonl", "pub.layers.annotation.annotationLayer")
    layers = by_key((record["value"]["expression"], record) for record in measures)
    result = []
    for expression in expressions:
        uri, value = expression["uri"], expression["value"]
        metadata = features(value)
        layer = layers.pop(uri)
        annotations = by_key((entry["label"], entry["value"]) for entry in layer["value"]["annotations"])
        result.append({
            "uri": uri,
            "annotationUri": layer["uri"],
            "text": value["text"],
            "verb": metadata["verb"],
            "generality": metadata["generality"],
            "roleset": metadata.get("roleset"),
            "concreteness": metadata.get("concreteness"),
            "measures": {key: float(annotations[key]) for key in LABELS if key in annotations},
            "unit": annotations.get("evaluation-time-unit"),
        })
    if layers:
        raise ValueError("An annotation refers to an expression outside the release projection")
    return sorted(result, key=lambda row: (row["verb"], row["generality"], row["text"]))


def validate(rows):
    legacy = json.loads(LEGACY.read_text())["sentences"]
    legacy_keys = {(row["t"], row["v"], row["g"]) for row in legacy}
    released_keys = {(row["text"], row["verb"], row["generality"]) for row in rows}
    if released_keys != legacy_keys or len(rows) != len(released_keys):
        raise ValueError("The projected Layers expressions do not match the explorer's stimulus inventory")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("release", type=Path, help="Directory containing the released Layers JSONL exports")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    rows = project(args.release)
    validate(rows)
    payload = json.dumps({"version": 1, "rows": rows}, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if OUTPUT.read_text() != payload:
            parser.exit(1, "The explorer projection differs from the Layers release.\n")
        return
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False) as target:
        target.write(payload)
    os.replace(target.name, OUTPUT)


if __name__ == "__main__":
    main()
