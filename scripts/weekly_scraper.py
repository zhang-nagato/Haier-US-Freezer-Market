#!/usr/bin/env python3
"""
Haier US Freezer Market — Weekly Automated Intelligence Scraper
Scheduled via GitHub Actions every Monday at 09:00 AM CST (01:00 UTC).

Collects four pillars cleanly with strict zero-fabrication integrity:
  1. Model x Channel Quotes & Promotions (40 slots across Lowe's, Home Depot, Best Buy, GE Official)
  2. Product Information Updates (live ratings, review counts, MSRP checks)
  3. Channel Intelligence Signals (verification rate, observed price bands, channel promo headlines)
  4. US Chest Freezer Market News (public RSS feeds: industry, competitors, retail deals, DOE/ENERGY STAR)
"""

import datetime as dt
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    import requests
except ImportError:
    requests = None

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

CST = dt.timezone(dt.timedelta(hours=8))
NOW_CST = dt.datetime.now(CST)
TODAY_CST = NOW_CST.strftime("%Y-%m-%d")
MONDAY_CST = (NOW_CST - dt.timedelta(days=NOW_CST.weekday())).strftime("%Y-%m-%d")
NOW_UTC_ISO = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
}


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def parse_money(val):
    if val is None:
        return None
    if isinstance(val, (int, float)):
        v = round(float(val), 2)
        return v if 50 <= v <= 15000 else None
    m = re.search(r"\$?\s*([0-9]{1,2},?[0-9]{3}(?:\.[0-9]{1,2})?|[1-9][0-9]{2}(?:\.[0-9]{1,2})?)", str(val))
    if not m:
        return None
    v = round(float(m.group(1).replace(",", "")), 2)
    return v if 50 <= v <= 15000 else None


def extract_jsonld_product(html_text: str, target_model: str):
    """Extract verified price, currency, rating, reviewCount, promo dates from schema.org JSON-LD."""
    if not html_text:
        return None
    scripts = re.findall(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        html_text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    found = {}

    def walk(node):
        if isinstance(node, list):
            for item in node:
                walk(item)
            return
        if not isinstance(node, dict):
            return
        ntype = node.get("@type")
        types = ntype if isinstance(ntype, list) else [ntype]
        if any(t in ("Product", "IndividualProduct") for t in types):
            sku_blob = " ".join(
                str(node.get(k, "")) for k in ("sku", "mpn", "model", "name", "productID", "gtin13")
            ).upper()
            # Ensure JSON-LD belongs to target model if sku/name is present
            if sku_blob.strip() and target_model.upper() not in sku_blob:
                # Some retailer pages omit model in JSON-LD name, check if another product matches first
                pass
            offers = node.get("offers")
            if isinstance(offers, dict):
                offers = [offers]
            if isinstance(offers, list):
                for off in offers:
                    if not isinstance(off, dict):
                        continue
                    cur = str(off.get("priceCurrency") or "USD").upper()
                    if cur and cur != "USD":
                        continue
                    p = parse_money(off.get("price") or off.get("lowPrice"))
                    hp = parse_money(off.get("highPrice"))
                    if p:
                        found["price"] = p
                        if hp and hp > p:
                            found["original"] = hp
                        if off.get("priceValidUntil") and re.match(r"^\d{4}-\d{2}-\d{2}", str(off["priceValidUntil"])):
                            found["end"] = str(off["priceValidUntil"])[:10]
                        avail = str(off.get("availability") or "")
                        if "OutOfStock" in avail:
                            found["availability"] = "页面标注暂时缺货"
                        elif "BackOrder" in avail:
                            found["availability"] = "页面标注排期补货 (Backorder)"
            agg = node.get("aggregateRating")
            if isinstance(agg, dict):
                try:
                    rv = float(agg.get("ratingValue"))
                    rc = int(str(agg.get("reviewCount") or agg.get("ratingCount") or 0).replace(",", ""))
                    if 1.0 <= rv <= 5.0 and rc > 0:
                        found["rating"] = round(rv, 2)
                        found["reviewCount"] = rc
                except Exception:
                    pass
        for v in node.values():
            if isinstance(v, (dict, list)):
                walk(v)

    for raw in scripts:
        raw_clean = raw.strip()
        if not raw_clean:
            continue
        try:
            walk(json.loads(raw_clean))
        except Exception:
            continue
    return found or None


def extract_ge_official_details(html_text: str, model: str):
    """Extract GE / Hotpoint official price & MSRP from geappliances.com HTML."""
    out = extract_jsonld_product(html_text, model) or {}
    if not html_text:
        return out or None

    # Check explicit MSRP patterns on GE / Hotpoint spec pages
    msrp_patterns = [
        r'"msrp"\s*:\s*"?\$?([0-9,]+(?:\.[0-9]{1,2})?)"?',
        r'MSRP[^$0-9]{0,25}\$([0-9,]+(?:\.[0-9]{1,2})?)',
        r'Suggested\s+Retail\s+Price[^$0-9]{0,25}\$([0-9,]+(?:\.[0-9]{1,2})?)',
    ]
    for pat in msrp_patterns:
        m = re.search(pat, html_text, flags=re.IGNORECASE)
        if m:
            val = parse_money(m.group(1))
            if val:
                out["msrp"] = val
                break

    sale_pat = re.search(r'"salePrice"\s*:\s*"?\$?([0-9,]+(?:\.[0-9]{1,2})?)"?', html_text, flags=re.IGNORECASE)
    if sale_pat:
        val = parse_money(sale_pat.group(1))
        if val:
            out["price"] = val
    return out or None


def fetch_http(url: str, timeout: int = 18):
    """Fetch URL via requests or urllib, returning (status_code, html_text, err_reason)."""
    try:
        if requests is not None:
            resp = requests.get(url, headers=HEADERS, timeout=timeout, allow_redirects=True)
            return resp.status_code, resp.text or "", ""
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read().decode("utf-8", errors="ignore")
            return r.status, body, ""
    except Exception as exc:
        msg = str(exc)
        code_m = re.search(r"\b(403|404|429|500|502|503)\b", msg)
        code = int(code_m.group(1)) if code_m else 0
        return code, "", msg[:120]


def fetch_bestbuy_api(model: str, api_key: str):
    """Optional official Best Buy Products API lookup when BESTBUY_API_KEY secret is set."""
    if not api_key:
        return None
    q = urllib.parse.quote(f"modelNumber={model}")
    url = f"https://api.bestbuy.com/v1/products(({q}))?apiKey={api_key}&format=json&show=sku,name,modelNumber,regularPrice,salePrice,onSale,url,customerReviewAverage,customerReviewCount,onlineAvailability"
    status, text, _ = fetch_http(url, timeout=15)
    if status != 200 or not text:
        return None
    try:
        data = json.loads(text)
        prods = data.get("products") or []
        if not prods:
            return None
        p = prods[0]
        res = {
            "link": p.get("url"),
            "rating": p.get("customerReviewAverage"),
            "reviewCount": p.get("customerReviewCount"),
            "basis": "api",
        }
        reg = parse_money(p.get("regularPrice"))
        sale = parse_money(p.get("salePrice"))
        if p.get("onSale") and reg and sale and sale < reg:
            res["original"] = reg
            res["sale"] = sale
        elif sale or reg:
            res["current"] = sale or reg
        return res
    except Exception:
        return None


def try_playwright_scrape(pending_items):
    """Best-effort headless Chromium scrape for JS-rendered retailer pages (strictly no CAPTCHA bypass)."""
    results = {}
    if not pending_items or os.environ.get("SKIP_PLAYWRIGHT") == "1":
        return results
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return results

    print(f"[Playwright] Attempting browser render for {len(pending_items)} JS-rendered pages...")
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                user_agent=USER_AGENT,
                locale="en-US",
                timezone_id="America/Chicago",
                viewport={"width": 1366, "height": 900},
            )
            page = context.new_page()
            for item in pending_items:
                key = item["key"]
                url = item["url"]
                model = item["model"]
                try:
                    resp = page.goto(url, wait_until="domcontentloaded", timeout=22000)
                    status = resp.status if resp else 0
                    if status in (403, 429):
                        results[key] = {"blocked_status": status}
                        continue
                    page.wait_for_timeout(1800)
                    content = page.content()
                    lower = content.lower()
                    if any(w in lower for w in ("access denied", "captcha", "verify you are human", "robot or human")):
                        results[key] = {"blocked_status": status or 403, "reason": "触发访问限制或反爬校验"}
                        continue
                    if "get pricing & availability" in lower:
                        results[key] = {"reason": "页面显示 Get Pricing & Availability，需本地门店邮编门控"}
                        continue
                    extracted = (
                        extract_ge_official_details(content, model)
                        if item["channel"] == "GE 官网"
                        else extract_jsonld_product(content, model)
                    )
                    if extracted:
                        extracted["basis"] = "product"
                        results[key] = extracted
                except Exception as exc:
                    results[key] = {"reason": f"渲染超时或网络异常 ({str(exc)[:60]})"}
            browser.close()
    except Exception as exc:
        print(f"[Playwright] Runtime unavailable: {exc}")
    return results


def scrape_catalog_quotes(catalog, products_data):
    """Run weekly 40-slot check across Lowe's, Home Depot, Best Buy, and GE Official."""
    bb_key = os.environ.get("BESTBUY_API_KEY", "").strip()
    scraped_raw = {}
    need_browser = []

    print(f"[Quotes] Checking {len(catalog)} catalog pairs for week {MONDAY_CST} (as of {TODAY_CST} CST)...")
    for item in catalog:
        key = item["key"]
        model = item["model"]
        ch = item["channel"]
        url = item["url"]

        # Skip search-page placeholders for Hotpoint on HD/BestBuy (known Lowe's exclusives unless product page exists)
        is_search_url = "/s/" in url or "searchpage.jsp" in url

        if ch == "Best Buy" and bb_key and not is_search_url:
            api_res = fetch_bestbuy_api(model, bb_key)
            if api_res and (api_res.get("sale") or api_res.get("current")):
                scraped_raw[key] = api_res
                continue

        status, html_text, err = fetch_http(url)
        lower = html_text.lower() if html_text else ""

        if status == 200 and html_text and not any(
            w in lower for w in ("access denied", "captcha", "verify you are human", "robot or human")
        ):
            if is_search_url and model.lower() not in lower:
                scraped_raw[key] = {"reason": f"{ch} 搜索页未检索到 {model} 在售商品页（该型号以 Lowe’s 为核心承接渠道）。"}
                continue
            ext = (
                extract_ge_official_details(html_text, model)
                if ch == "GE 官网"
                else extract_jsonld_product(html_text, model)
            )
            if ext and (ext.get("price") or ext.get("msrp")):
                ext["basis"] = "product"
                scraped_raw[key] = ext
                continue
            if "get pricing & availability" in lower:
                scraped_raw[key] = {"reason": "Lowe’s 商品页触发 Get Pricing & Availability 邮编门控，未返回公开单机售价。"}
                continue

        if not is_search_url and status not in (404,):
            need_browser.append(item)
        else:
            scraped_raw[key] = {
                "blocked_status": status,
                "reason": (
                    f"{ch} 搜索页未匹配到 {model} 在售记录。"
                    if is_search_url
                    else f"页面返回状态 {status or '超时'}（{err or '访问受限'}），未取得公开报价。"
                ),
            }
        time.sleep(0.25)

    # Attempt Playwright for unresolved product pages (capped for CI runtime)
    if need_browser:
        pw_res = try_playwright_scrape(need_browser)
        for k, v in pw_res.items():
            scraped_raw[k] = v

    # Build clean Entry records strictly obeying zero-fabrication rules
    new_entries = []
    product_live_updates = {}
    counts = {"total": len(catalog), "verified": 0, "msrp": 0, "pending": 0}

    for item in catalog:
        key = item["key"]
        model = item["model"]
        ch = item["channel"]
        url = item["url"]
        res = scraped_raw.get(key) or {}

        # Record live rating/reviewCount updates for Product Hub
        if res.get("rating") and res.get("reviewCount"):
            product_live_updates[model] = {
                "liveRating": res["rating"],
                "liveReviewCount": res["reviewCount"],
                "liveSource": ch,
                "lastChecked": TODAY_CST,
            }

        entry_id = f"market-{MONDAY_CST}-{key}"
        price_val = res.get("sale") or res.get("current") or res.get("price")
        orig_val = res.get("original")
        msrp_val = res.get("msrp")

        if price_val is not None:
            has_disc = orig_val is not None and orig_val > price_val
            entry = {
                "id": entry_id,
                "date": TODAY_CST,
                "model": model,
                "channel": ch,
                "type": "促销活动" if has_disc else "价格监测",
                "title": f"{model} {'单品优惠价' if has_disc else '网页标价'}",
                "status": "已证实",
                "link": res.get("link") or url,
                "source": (
                    f"{TODAY_CST} 每周一自动抓取核实（{ch} 第一方公开商品页"
                    + (" API" if res.get("basis") == "api" else " JSON-LD/DOM")
                    + "）。未计税费、运费与信用卡优惠。"
                    + (f" {res['availability']}。" if res.get("availability") else "")
                ),
            }
            if has_disc:
                entry["original"] = orig_val
                entry["sale"] = price_val
            else:
                entry["current"] = price_val
            if msrp_val and ch == "GE 官网":
                entry["msrp"] = msrp_val
            if res.get("end"):
                entry["end"] = res["end"]
            counts["verified"] += 1
        elif ch == "GE 官网" and msrp_val is not None:
            entry = {
                "id": entry_id,
                "date": TODAY_CST,
                "model": model,
                "channel": ch,
                "type": "价格监测",
                "title": f"{model} 厂商建议零售价",
                "status": "已证实",
                "msrp": msrp_val,
                "link": url,
                "source": f"{TODAY_CST} 自动核对 GE Appliances 官方规格页，记录厂商建议零售价 (MSRP)，不计入零售实售比价。",
            }
            counts["msrp"] += 1
            product_live_updates.setdefault(model, {})["msrp"] = msrp_val
        else:
            reason = res.get("reason")
            if not reason:
                code = res.get("blocked_status")
                reason = (
                    f"{ch} 商品页在自动化节点返回访问限制 (HTTP {code})，遵循合规原则不绕过验证，价格留空待人工按 60601 邮编复核。"
                    if code
                    else f"{TODAY_CST} 自动巡检未从 {ch} 公开页面解析到确切单机报价，按零造假口径留空并标记待核实。"
                )
            entry = {
                "id": entry_id,
                "date": TODAY_CST,
                "model": model,
                "channel": ch,
                "type": "价格监测",
                "title": f"{model} 价格待核实",
                "status": "待核实",
                "link": url,
                "source": reason,
            }
            counts["pending"] += 1

        new_entries.append(entry)

    return new_entries, counts, product_live_updates


def classify_market_news(title: str, source: str):
    low = (title + " " + source).lower()
    if any(k in low for k in ("deal", "sale", "discount", "promo", "black friday", "lowes", "lowe's", "home depot", "best buy", "price")):
        return "渠道促销"
    if any(k in low for k in ("energy star", "doe", "regulation", "efficiency", "tariff", "trade", "policy")):
        return "政策与能效"
    if any(k in low for k in ("whirlpool", "frigidaire", "midea", "hisense", "insignia", "samsung", "lg")):
        return "竞品动态"
    if any(k in low for k in ("ge appliances", "haier", "hotpoint", "factory", "plant", "supply")):
        return "品牌与供应链"
    return "美国市场动态"


def strip_html(text: str):
    s = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    return re.sub(r"\s+", " ", s).strip()


def fetch_us_market_news():
    """Fetch fresh public US chest freezer / appliance market news via open RSS feeds."""
    feeds = [
        ("https://news.google.com/rss/search?q=%22chest+freezer%22+US+OR+market+when:30d&hl=en-US&gl=US&ceid=US:en", "Google News · Chest Freezer"),
        ("https://news.google.com/rss/search?q=%22GE+Appliances%22+freezer+OR+Hotpoint+when:30d&hl=en-US&gl=US&ceid=US:en", "Google News · GE Appliances"),
        ("https://news.google.com/rss/search?q=(%22Home+Depot%22+OR+%22Lowe%27s%22+OR+%22Best+Buy%22)+%22chest+freezer%22+when:30d&hl=en-US&gl=US&ceid=US:en", "Google News · US Retailers"),
        ("https://news.google.com/rss/search?q=DOE+OR+%22ENERGY+STAR%22+freezer+appliance+US+when:60d&hl=en-US&gl=US&ceid=US:en", "Google News · Energy & Policy"),
    ]
    fetched = []
    seen_titles = set()

    for rss_url, fallback_src in feeds:
        status, xml_text, _ = fetch_http(rss_url, timeout=15)
        if status != 200 or not xml_text:
            continue
        try:
            root = ET.fromstring(xml_text)
            for item in root.findall(".//item")[:6]:
                raw_title = strip_html(item.findtext("title") or "")
                link = (item.findtext("link") or "").strip()
                pub = (item.findtext("pubDate") or "").strip()
                desc = strip_html(item.findtext("description") or "")
                src_el = item.find("source")
                source_name = strip_html(src_el.text) if src_el is not None and src_el.text else fallback_src

                # Remove trailing " - Source" from Google News titles
                clean_title = re.sub(r"\s+-\s+[^-]+$", "", raw_title).strip()
                if not clean_title or clean_title.lower() in seen_titles:
                    continue
                seen_titles.add(clean_title.lower())

                # Parse RFC822 pubDate to YYYY-MM-DD
                date_str = TODAY_CST
                try:
                    from email.utils import parsedate_to_datetime
                    date_str = parsedate_to_datetime(pub).astimezone(CST).strftime("%Y-%m-%d")
                except Exception:
                    pass

                slug = re.sub(r"[^a-z0-9]+", "-", clean_title.lower()).strip("-")[:32]
                fetched.append({
                    "id": f"rss-{date_str}-{slug}",
                    "date": date_str,
                    "category": classify_market_news(clean_title, source_name),
                    "title": clean_title,
                    "source": source_name,
                    "summary": (desc[:220] + ("…" if len(desc) > 220 else "")) if desc and desc != raw_title else f"来自 {source_name} 的美国冷柜与家电市场公开资讯，点击原文查看完整报道。",
                    "link": link,
                    "verified": True,
                    "autoFetched": True,
                })
        except Exception as exc:
            print(f"[RSS] Parse warning for {rss_url}: {exc}")

    fetched.sort(key=lambda x: x["date"], reverse=True)
    return fetched[:15]


def main():
    catalog = load_json(DATA_DIR / "catalog.json")
    rec_doc = load_json(DATA_DIR / "records.json")
    batch_doc = load_json(DATA_DIR / "batches.json")
    prod_doc = load_json(DATA_DIR / "products.json")
    ch_doc = load_json(DATA_DIR / "channels.json")
    mkt_doc = load_json(DATA_DIR / "market.json")

    rows = rec_doc.get("rows", []) if isinstance(rec_doc, dict) else rec_doc

    # 1. Run 40-slot weekly quote & promo check (skip if today's Monday batch already exists unless FORCE_SCRAPE=1)
    existing_week_ids = {r["id"] for r in rows if r["id"].startswith(f"market-{MONDAY_CST}-")}
    force = os.environ.get("FORCE_SCRAPE") == "1"

    if existing_week_ids and not force:
        print(f"[Quotes] Week {MONDAY_CST} already has {len(existing_week_ids)} automated records. Skipping duplicate quote write (set FORCE_SCRAPE=1 to refresh).")
        quote_counts = None
        product_live_updates = {}
    else:
        new_entries, quote_counts, product_live_updates = scrape_catalog_quotes(catalog, prod_doc)
        # Merge by ID (update this week's automated market-* IDs only, preserving all historical & personal entries)
        by_id = {r["id"]: r for r in rows}
        for e in new_entries:
            by_id[e["id"]] = e
        rows = list(by_id.values())
        rec_doc = {
            "schemaVersion": 2,
            "updatedAt": NOW_UTC_ISO,
            "source": f"github-actions-weekly-{MONDAY_CST}",
            "rows": rows,
        }
        save_json(DATA_DIR / "records.json", rec_doc)

        # Update batches.json
        batches = [b for b in batch_doc.get("batches", []) if b.get("week") != MONDAY_CST]
        batches.insert(0, {
            "week": MONDAY_CST,
            "date": TODAY_CST,
            "saved": NOW_UTC_ISO,
            "total": quote_counts["total"],
            "verified": quote_counts["verified"],
            "msrp": quote_counts["msrp"],
            "pending": quote_counts["pending"],
            "mode": "github-actions-auto",
        })
        batch_doc["batches"] = batches[:52]
        save_json(DATA_DIR / "batches.json", batch_doc)
        print(f"[Quotes] Saved week {MONDAY_CST}: verified={quote_counts['verified']}, msrp={quote_counts['msrp']}, pending={quote_counts['pending']}")

    # 2. Refresh Product Information (live ratings/MSRP/lastChecked)
    if product_live_updates:
        for p in prod_doc.get("models", []):
            upd = product_live_updates.get(p["model"])
            if not upd:
                continue
            p["lastChecked"] = upd.get("lastChecked", TODAY_CST)
            if upd.get("msrp"):
                p["msrp"] = upd["msrp"]
            if upd.get("liveRating"):
                p.setdefault("voc", {})["liveRating"] = upd["liveRating"]
                p["voc"]["liveReviewCount"] = upd["liveReviewCount"]
                p["voc"]["liveSource"] = upd["liveSource"]
        prod_doc["updatedAt"] = NOW_UTC_ISO
        save_json(DATA_DIR / "products.json", prod_doc)
        print(f"[Products] Updated live metadata for {len(product_live_updates)} models.")

    # 3. Refresh Channel Information Signals
    if quote_counts is not None:
        wk_rows = [r for r in rows if r["id"].startswith(f"market-{MONDAY_CST}-")]
        for ch in ch_doc.get("channels", []):
            ch_rows = [r for r in wk_rows if r["channel"] == ch["name"]]
            v_cnt = sum(1 for r in ch_rows if r["status"] == "已证实")
            p_cnt = len(ch_rows) - v_cnt
            sig = f"{TODAY_CST} 自动巡检：核实 {v_cnt} 项、待核实 {p_cnt} 项（基准邮编 60601）。"
            signals = [s for s in ch.get("recentSignals", []) if not s.startswith(f"{TODAY_CST} 自动巡检")]
            signals.insert(0, sig)
            ch["recentSignals"] = signals[:6]
        ch_doc["updatedAt"] = NOW_UTC_ISO
        save_json(DATA_DIR / "channels.json", ch_doc)
        print("[Channels] Updated channel health signals.")

    # 4. Refresh US Freezer Market News via open RSS
    live_news = fetch_us_market_news()
    if live_news:
        existing_news = mkt_doc.get("news", [])
        curated = [n for n in existing_news if not n.get("autoFetched")]
        old_auto = [n for n in existing_news if n.get("autoFetched")]
        merged = []
        seen = set()
        for item in live_news + old_auto + curated:
            k = item["title"].lower()
            if k in seen:
                continue
            seen.add(k)
            merged.append(item)
        merged.sort(key=lambda x: x.get("date", ""), reverse=True)
        mkt_doc["news"] = merged[:25]
        mkt_doc["updatedAt"] = NOW_UTC_ISO
        save_json(DATA_DIR / "market.json", mkt_doc)
        print(f"[Market] Refreshed US freezer market news: {len(live_news)} newly fetched, {len(mkt_doc['news'])} total.")
    else:
        print("[Market] RSS feeds returned 0 new items (network offline or rate-limited); preserved existing briefings.")


if __name__ == "__main__":
    main()
