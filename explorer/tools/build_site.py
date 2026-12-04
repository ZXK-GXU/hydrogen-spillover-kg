"""Build a file://-compatible bundle from an explicit, versioned snapshot.

Python 3.10+, standard library only. No network, installations or extraction.
"""

import argparse
import json
from pathlib import Path

SCHEMA = "hsa-viewer-2"


def validate(data):
    if data.get("schema") != SCHEMA:
        raise ValueError("Unsupported snapshot schema")
    for key in ("meta", "summary", "papers", "records", "levels", "audit", "descriptors", "validation", "manuscript"):
        if key not in data:
            raise ValueError("Missing snapshot key: " + key)
    manuscript = data["manuscript"]
    for key in ("index", "secondRead", "recall", "author", "k1", "k2", "k3", "r6"):
        if key not in manuscript:
            raise ValueError("Missing manuscript-check key: " + key)
    if not manuscript["index"] or any("present" not in row for row in manuscript["index"]):
        raise ValueError("Manuscript number index without verification status")
    papers = {p["id"]: p for p in data["papers"]}
    if len(papers) != len(data["papers"]):
        raise ValueError("Duplicate paper IDs")
    ids = set()
    for record in data["records"]:
        if record["id"] in ids or record["paper"] not in papers:
            raise ValueError("Duplicate or orphan record")
        ids.add(record["id"])
        if not isinstance(record["page"], int) or record["page"] < 1:
            raise ValueError("Invalid source page")
        if record["kind"] not in ("claim", "measurement"):
            raise ValueError("Invalid record type")
        if record["kind"] == "claim" and record["provenance"] not in ("this_paper", "cited_work"):
            raise ValueError("Missing claim provenance")
        if data["meta"]["mode"] == "research" and not record.get("quote"):
            raise ValueError("Research record without a quotation")
        for review in record.get("review", []) + [v for e in record.get("evidence", []) for v in e.get("review", [])]:
            if review.get("verdict") not in ("confirmed", "field_error_minor", "field_error_major", "unsupported"):
                raise ValueError("Unknown second-read verdict on " + record["id"])
    for metric in data["validation"]["original"]:
        if not all(k in metric for k in ("precision", "recall", "recallNote", "scope")):
            raise ValueError("Precision without matched recall disclosure")
    json.dumps(data, allow_nan=False)
    return data


def write_bundle(data, target):
    validate(data)
    # Defend against closing script tags and JavaScript line terminators even if
    # a later consumer chooses inline embedding. The viewer itself uses src=.
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    payload = payload.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    payload = payload.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("window.HSA_DATA=" + payload + ";\n", encoding="utf-8")


def main():
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=Path, default=root / "data/snapshot.public.json")
    parser.add_argument("--output", type=Path, default=root / "data/bundle.js")
    args = parser.parse_args()
    data = json.loads(args.snapshot.read_text(encoding="utf-8"))
    write_bundle(data, args.output)
    print(f"Built {data['meta']['mode']} bundle: {len(data['papers'])} papers, {len(data['records'])} records")


if __name__ == "__main__":
    main()
