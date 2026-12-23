#!/usr/bin/env python3
"""
Ingests user-uploaded Excel (.xlsx), CSV, or JSON files placed in `uploads/`
and merges valid records cleanly into `data/records.json`.
Processed files are archived into `uploads/processed/`.
"""

import csv
import datetime as dt
import json
import re
import shutil
import uuid
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UPLOADS_DIR = ROOT / "uploads"
PROCESSED_DIR = UPLOADS_DIR / "processed"
RECORDS_PATH = ROOT / "data" / "records.json"

VALID_MODELS = {
    "FCM9SRWW", "FCM11SRWW", "FCM16SLWW", "FCM16DLWW", "FCM22DLWW",
    "HCM9QWWW", "HCM9CWCD", "HCM16QWWW", "HCM18QWWW", "HCM22QWWW", "全型号",
}
VALID_TYPES = {"价格监测", "促销活动", "渠道策略", "季节性需求", "销售表现", "库存与订单", "月度订单"}
VALID_STATES = {"已证实", "推测", "待核实"}
NUM_COLS = {"original", "sale", "current", "msrp", "units", "stock", "orders"}

HEADER_MAP = {
    "记录ID": "id", "id": "id",
    "信息截至日期": "date", "日期": "date", "截至日期": "date", "date": "date",
    "型号": "model", "产品型号": "model", "model": "model",
    "渠道": "channel", "channel": "channel",
    "信息类型": "type", "动态类型": "type", "type": "type",
    "摘要": "title", "动态摘要": "title", "title": "title",
    "核实状态": "status", "信息可靠性": "status", "status": "status",
    "原价": "original", "original": "original",
    "折扣价": "sale", "活动价": "sale", "sale": "sale",
    "单机标价": "current", "现价": "current", "current": "current",
    "建议零售价": "msrp", "msrp": "msrp",
    "地区或邮编": "location", "地区 / ZIP Code": "location", "location": "location",
    "优惠说明": "promotion", "promotion": "promotion",
    "活动开始": "start", "start": "start",
    "活动结束": "end", "end": "end",
    "周销量": "units", "units": "units",
    "期末库存": "stock", "stock": "stock",
    "订单量": "orders", "orders": "orders",
    "订单月份": "month", "月份": "month", "month": "month",
    "来源说明": "source", "来源": "source", "备注": "source", "source": "source",
    "来源链接": "link", "链接": "link", "link": "link",
    "影响判断": "impact", "需求影响": "impact", "impact": "impact",
    "建议行动": "action", "后续行动": "action", "action": "action",
}


def norm_channel(ch: str) -> str:
    s = (ch or "").strip()
    if re.match(r"^lowe['’`]?s$", s, re.I): return "Lowe’s"
    if re.match(r"^(home\s*depot|thd)$", s, re.I): return "Home Depot"
    if re.match(r"^(best\s*buy|bb)$", s, re.I): return "Best Buy"
    if re.match(r"^(ge\s*官网|ge官方|ge)$", s, re.I): return "GE 官网"
    if re.match(r"^walmart$", s, re.I): return "Walmart"
    if re.match(r"^costco$", s, re.I): return "Costco"
    return s or "未分渠道"


def excel_serial_to_date(val):
    try:
        n = float(val)
        if 35000 <= n <= 60000:
            base = dt.date(1899, 12, 30)
            return (base + dt.timedelta(days=round(n))).isoformat()
    except Exception:
        pass
    return str(val).strip()


def read_xlsx_rows(path: Path):
    """Read rows from first matching sheet in an .xlsx file (stdlib only, no openpyxl required)."""
    with zipfile.ZipFile(path) as z:
        ns = {
            "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
            "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        }
        sst = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("m:si", ns):
                sst.append("".join(t.text or "" for t in si.findall(".//m:t", ns)))
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rid_map = {el.attrib["Id"]: el.attrib["Target"] for el in rels}

        all_sheets = []
        for sh in wb.findall(".//m:sheet", ns):
            name = sh.attrib["name"]
            rid = sh.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
            target = rid_map[rid].lstrip("/")
            if not target.startswith("xl/"):
                target = "xl/" + target
            sroot = ET.fromstring(z.read(target))
            grid = []
            for row in sroot.findall(".//m:sheetData/m:row", ns):
                vals = []
                for c in row.findall("m:c", ns):
                    ref = c.attrib.get("r", "")
                    m = re.match(r"([A-Z]+)", ref)
                    idx = 0
                    if m:
                        for ch in m.group(1):
                            idx = idx * 26 + (ord(ch) - 64)
                        idx -= 1
                    t = c.attrib.get("t")
                    v = c.find("m:v", ns)
                    isel = c.find("m:is", ns)
                    if t == "s" and v is not None:
                        val = sst[int(v.text)]
                    elif t == "inlineStr" and isel is not None:
                        val = "".join(x.text or "" for x in isel.findall(".//m:t", ns))
                    elif v is not None:
                        val = v.text or ""
                    else:
                        val = ""
                    while len(vals) <= idx:
                        vals.append("")
                    vals[idx] = val
                if any(str(x).strip() for x in vals):
                    grid.append(vals)
            all_sheets.append((name, grid))

        for preferred in ("监测记录", "市场动态", "价格监测"):
            for name, grid in all_sheets:
                if preferred in name and len(grid) >= 2:
                    return grid
        return all_sheets[0][1] if all_sheets else []


def parse_file(path: Path):
    suffix = path.suffix.lower()
    if suffix == ".json":
        obj = json.loads(path.read_text(encoding="utf-8"))
        return obj["rows"] if isinstance(obj, dict) and "rows" in obj else (obj if isinstance(obj, list) else [])
    if suffix == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            grid = list(csv.reader(f))
    elif suffix == ".xlsx":
        grid = read_xlsx_rows(path)
    else:
        return []

    if len(grid) < 2:
        return []
    headers = []
    for h in grid[0]:
        clean = re.sub(r"[（(](美元|台)[）)]$", "", str(h).strip().rstrip(" *")).strip()
        headers.append(HEADER_MAP.get(clean) or HEADER_MAP.get(clean.lower()))

    records = []
    today_str = dt.date.today().isoformat()
    for row in grid[1:]:
        rec = {}
        for i, key in enumerate(headers):
            if not key or i >= len(row):
                continue
            raw = str(row[i]).strip()
            if not raw:
                continue
            if key in ("date", "start", "end") and re.match(r"^\d{5}(\.\d+)?$", raw):
                raw = excel_serial_to_date(raw)
            if key in NUM_COLS:
                try:
                    num = float(re.sub(r"[$,¥,\s]", "", raw))
                    rec[key] = int(round(num)) if key in ("units", "stock", "orders") else round(num, 2)
                except ValueError:
                    continue
            else:
                rec[key] = raw

        model = str(rec.get("model", "")).upper()
        if model not in VALID_MODELS:
            continue
        rec["model"] = model
        rec["channel"] = norm_channel(rec.get("channel", ""))
        rec["id"] = rec.get("id") or f"upload-{uuid.uuid4().hex[:12]}"
        rec["date"] = rec.get("date") if re.match(r"^\d{4}-\d{2}-\d{2}$", str(rec.get("date", ""))) else today_str
        rec["type"] = rec.get("type") if rec.get("type") in VALID_TYPES else ("促销活动" if rec.get("sale") else "价格监测")
        rec["status"] = rec.get("status") if rec.get("status") in VALID_STATES else "已证实"
        rec["title"] = rec.get("title") or f"{model} 上传更新"
        rec["source"] = rec.get("source") or f"来自仓库上传文件 {path.name}"
        records.append(rec)
    return records


def main():
    if not UPLOADS_DIR.exists():
        return
    files = sorted(
        p for p in UPLOADS_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in (".xlsx", ".csv", ".json")
    )
    if not files:
        print("[Ingest] No pending files in uploads/.")
        return

    rec_doc = json.loads(RECORDS_PATH.read_text(encoding="utf-8"))
    rows = rec_doc.get("rows", []) if isinstance(rec_doc, dict) else rec_doc
    by_id = {r["id"]: r for r in rows}

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    total_merged = 0
    for f in files:
        parsed = parse_file(f)
        for r in parsed:
            by_id[r["id"]] = r
        total_merged += len(parsed)
        stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d_%H%M%S")
        shutil.move(str(f), str(PROCESSED_DIR / f"{stamp}_{f.name}"))
        print(f"[Ingest] Merged {len(parsed)} records from {f.name} -> archived to uploads/processed/")

    if total_merged > 0:
        rec_doc = {
            "schemaVersion": 2,
            "updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source": "repo-uploads-ingest",
            "rows": list(by_id.values()),
        }
        RECORDS_PATH.write_text(json.dumps(rec_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[Ingest] Saved records.json with {len(by_id)} total records.")


if __name__ == "__main__":
    main()
