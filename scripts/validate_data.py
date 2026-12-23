#!/usr/bin/env python3
"""
Validates all public JSON datasets and ensures zero sensitive internal data leaks
before committing or publishing to GitHub Pages.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

REQUIRED_FILES = [
    "records.json",
    "batches.json",
    "catalog.json",
    "products.json",
    "channels.json",
    "market.json",
]

FORBIDDEN_TERMS = [
    "FOB 原值",
    "成本表原值",
    "丁鸽",
    "李杰华",
    "米蔚峰",
    "Trent.Jacobi",
    "brad.kueshner",
    "alex.gardner",
    "人单酬",
]


def main():
    errors = []
    for fn in REQUIRED_FILES:
        p = DATA_DIR / fn
        if not p.exists():
            errors.append(f"Missing required data file: data/{fn}")
            continue
        raw = p.read_text(encoding="utf-8")
        try:
            obj = json.loads(raw)
        except json.JSONDecodeError as e:
            errors.append(f"Invalid JSON in data/{fn}: {e}")
            continue

        for term in FORBIDDEN_TERMS:
            if term in raw:
                errors.append(f"Sensitive internal term {term!r} detected in public data/{fn}!")

        if fn == "records.json":
            rows = obj.get("rows", []) if isinstance(obj, dict) else obj
            if len(rows) < 50:
                errors.append(f"records.json unexpectedly small ({len(rows)} rows)")
            ids = set()
            for r in rows:
                for req in ("id", "date", "model", "channel", "type", "title", "status", "source"):
                    if not r.get(req):
                        errors.append(f"Record {r.get('id')} missing field {req}")
                        break
                if r.get("id") in ids:
                    errors.append(f"Duplicate record ID: {r.get('id')}")
                ids.add(r.get("id"))
        elif fn == "catalog.json":
            if len(obj) != 40:
                errors.append(f"catalog.json expected 40 entries, got {len(obj)}")
        elif fn == "products.json":
            if len(obj.get("models", [])) < 10:
                errors.append("products.json expected at least 10 monitored models")

    if errors:
        print("VALIDATION FAILED:")
        for e in errors[:20]:
            print("  -", e)
        sys.exit(1)

    print("VALIDATION PASSED: all 6 datasets verified cleanly with zero leaks.")


if __name__ == "__main__":
    main()
