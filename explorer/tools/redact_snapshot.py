"""Create a quotation-free public snapshot; reject unexpected record fields."""

import argparse
import json
import re
from copy import deepcopy
from pathlib import Path

PRIVATE_FIELDS = {"quote", "description", "conditions", "note", "signoff", "abstract",
                  "source_path", "batch", "first_author", "pdf_metadata", "author_note", "open_point"}
RECORD_FIELDS = {
    "id", "paper", "item", "kind", "system", "systemId", "donor", "acceptor", "family",
    "page", "pageLabel", "quantity", "direction", "provenance", "provenanceLabel",
    "value", "declared", "corrected", "surrogate", "levelDrop", "evidence",
    "review", "reviewVerdict", "reviewLabel", "reviewPopulations", "levelV4", "levelChangedV4",
}
EVIDENCE_FIELDS = {"page", "probe", "level", "surrogate", "indicator", "review"}
REVIEW_FIELDS = {"population", "verdict", "verdictLabel", "fields", "corrected", "check", "confidence", "humanVerdict"}
PAPER_FIELDS = {"id", "title", "doi", "year", "journal", "role", "claimCount", "measurementCount", "systems"}
SYSTEM_FIELDS = {"id", "label", "donor", "acceptor"}
META_FIELDS = {"release", "version", "mode", "modeLabel", "model", "ontology", "prompt",
               "quotePolicy", "inputHashes", "statisticsEngine"}
ROOT_FIELDS = {"schema", "meta", "summary", "papers", "records", "levels", "audit",
               "descriptors", "validation", "manuscript", "spotlight"}


def strip_notes(value):
    """Drop free-text reader and author notes; structured verdicts stay."""
    if isinstance(value, dict):
        return {k: strip_notes(v) for k, v in value.items() if k not in PRIVATE_FIELDS}
    if isinstance(value, list):
        return [strip_notes(v) for v in value]
    return value


def assert_public(data):
    if data.get("meta", {}).get("mode") != "public" or set(data) != ROOT_FIELDS:
        raise ValueError("Not an approved public snapshot")
    if set(data["meta"]) - META_FIELDS:
        raise ValueError("Unexpected metadata")
    for row in data["records"]:
        if set(row) - RECORD_FIELDS:
            raise ValueError("Unexpected public record fields")
        for item in row["evidence"]:
            if set(item) - EVIDENCE_FIELDS:
                raise ValueError("Unexpected public evidence fields")
        for review in row.get("review", []) + [v for e in row["evidence"] for v in e.get("review", [])]:
            if set(review) - REVIEW_FIELDS:
                raise ValueError("Unexpected public second-read fields")
    for paper in data["papers"]:
        if set(paper) - PAPER_FIELDS or any(set(s) - SYSTEM_FIELDS for s in paper["systems"]):
            raise ValueError("Unexpected bibliography fields")
    def inspect(value):
        if isinstance(value, dict):
            if PRIVATE_FIELDS.intersection(value):
                raise ValueError("Private source field in public snapshot")
            for child in value.values():
                inspect(child)
        elif isinstance(value, list):
            for child in value:
                inspect(child)
        elif isinstance(value, str):
            if re.search(r"(?<![A-Za-z0-9])[A-Za-z]:[\\/]|/publicfs\d*[/\-]|/home/|/Users/|BEGIN [A-Z ]*PRIVATE KEY", value):
                raise ValueError("Private filesystem or key material in public snapshot")
            if re.search(r"\b(?:sk-|ghp_|github_pat_)[A-Za-z0-9_]{20,}", value):
                raise ValueError("Credential-shaped string in public snapshot")
    inspect(data)
    return data


def redact(research):
    if set(research) != ROOT_FIELDS:
        raise ValueError("Unexpected snapshot root fields")
    data = deepcopy(research)
    data["meta"] = {k: v for k, v in data["meta"].items() if k in META_FIELDS}
    data["meta"].update(
        mode="public", modeLabel="PUBLIC / NO QUOTATIONS",
        quotePolicy="Source quotations are withheld from this public package. Paper identifiers, DOI and pages remain available. The local research build retains quotations.",
    )
    data["papers"] = [{k: v for k, v in row.items() if k in PAPER_FIELDS} for row in data["papers"]]
    for paper in data["papers"]:
        paper["systems"] = [{k: v for k, v in s.items() if k in SYSTEM_FIELDS} for s in paper["systems"]]
    data["records"] = [{k: v for k, v in row.items() if k in RECORD_FIELDS} for row in data["records"]]
    for row in data["records"]:
        row["evidence"] = [{k: v for k, v in e.items() if k in EVIDENCE_FIELDS} for e in row["evidence"]]
        row["review"] = [{k: v for k, v in r.items() if k in REVIEW_FIELDS} for r in row.get("review", [])]
        for e in row["evidence"]:
            e["review"] = [{k: v for k, v in r.items() if k in REVIEW_FIELDS} for r in e.get("review", [])]
    # Free-form audit notes are unnecessary for the public record table.
    for row in data["audit"].get("directions", []):
        row.pop("note", None)
    # Reader and author notes paraphrase source sentences; the public build keeps
    # only structured verdicts, counts and page references.
    data["manuscript"] = strip_notes(data["manuscript"])
    return assert_public(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = redact(json.loads(args.source.read_text(encoding="utf-8")))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print("Public snapshot written; no source quotations retained.")
