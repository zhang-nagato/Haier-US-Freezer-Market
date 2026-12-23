// Pure-JS Zero-Dependency OOXML (.xlsx) Reader & Writer + CSV / TSV / JSON / Markdown Smart Importer
// Works 100% locally in every modern browser (zero external CDN required).

import {
  COLUMNS,
  NUM_COLS,
  MODELS,
  errorOf,
  priceOf,
  normalizeChannel,
  dateOK,
  today,
} from "./analytics.js";

const KEYS = Object.keys(COLUMNS);

// =========================================================================
// CRC-32 & Minimal Spec-Compliant ZIP Reader/Writer
// =========================================================================
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function inflateRaw(data) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前浏览器不支持原生解压，请升级浏览器或导出为 CSV/JSON 导入");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(data);
  writer.close();
  const chunks = [];
  const reader = ds.readable.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function unzipBytes(buf) {
  const bytes = new Uint8Array(buf);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate End of Central Directory (EOCD: 0x06054b50)
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("无效的 Excel (.xlsx) 文件格式");

  const cdCount = view.getUint16(eocd + 10, true);
  let cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder("utf-8");
  const files = new Map();

  for (let idx = 0; idx < cdCount; idx++) {
    if (view.getUint32(cdOff, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOff + 10, true);
    const compSize = view.getUint32(cdOff + 20, true);
    const nameLen = view.getUint16(cdOff + 28, true);
    const extraLen = view.getUint16(cdOff + 30, true);
    const commentLen = view.getUint16(cdOff + 32, true);
    const localOff = view.getUint32(cdOff + 42, true);
    const name = dec.decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
    cdOff += 46 + nameLen + extraLen + commentLen;

    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      files.set(name, raw);
    } else if (method === 8) {
      files.set(name, await inflateRaw(raw));
    }
  }
  return files;
}

function buildZipStore(entries) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBytes = enc.encode(name);
    const dataBytes = typeof content === "string" ? enc.encode(content) : content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + size;
  }

  const cdStart = offset;
  const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);

  const all = [...localParts, ...centralParts, eocd];
  const totalLen = all.reduce((s, a) => s + a.length, 0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of all) {
    result.set(part, pos);
    pos += part.length;
  }
  return result;
}

// =========================================================================
// Excel (.xlsx) Reader
// =========================================================================
function colRefToIndex(ref) {
  const m = String(ref || "").match(/^([A-Z]+)/i);
  if (!m) return -1;
  let idx = 0;
  for (const ch of m[1].toUpperCase()) idx = idx * 26 + (ch.charCodeAt(0) - 64);
  return idx - 1;
}

export function excelSerialToDate(serial) {
  const num = Number(serial);
  if (!Number.isFinite(num) || num < 35000 || num > 60000) return null;
  // Excel epoch 1899-12-30
  const ms = Date.UTC(1899, 11, 30) + Math.round(num) * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export async function readXlsxWorkbook(arrayBuffer) {
  const files = await unzipBytes(arrayBuffer);
  const dec = new TextDecoder("utf-8");
  const parser = new DOMParser();

  const getXml = (path) => {
    const raw = files.get(path) || files.get(path.replace(/^\/+/, ""));
    if (!raw) return null;
    const text = dec.decode(raw).replace(/^\ufeff/, "");
    return parser.parseFromString(text, "application/xml");
  };

  // Shared strings (namespace-agnostic: handles both <si> and <x:si>)
  const sst = [];
  const sstDoc = getXml("xl/sharedStrings.xml");
  if (sstDoc) {
    for (const si of sstDoc.getElementsByTagNameNS("*", "si")) {
      const ts = si.getElementsByTagNameNS("*", "t");
      let str = "";
      for (const t of ts) str += t.textContent || "";
      sst.push(str);
    }
  }

  const wbDoc = getXml("xl/workbook.xml");
  const relsDoc = getXml("xl/_rels/workbook.xml.rels");
  if (!wbDoc || !relsDoc) throw new Error("无法解析 Excel 工作簿结构");

  const relMap = new Map();
  for (const rel of relsDoc.getElementsByTagNameNS("*", "Relationship")) {
    relMap.set(rel.getAttribute("Id"), rel.getAttribute("Target"));
  }

  const sheets = [];
  for (const sh of wbDoc.getElementsByTagNameNS("*", "sheet")) {
    const name = sh.getAttribute("name") || "Sheet";
    const rid =
      sh.getAttribute("r:id") ||
      sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ||
      Array.from(sh.attributes).find((a) => a.localName === "id")?.value ||
      "";
    let target = (relMap.get(rid) || "").replace(/^\/+/, "").replace(/^\.\.\//, "");
    if (target && !target.startsWith("xl/")) target = "xl/" + target;
    const sDoc = getXml(target);
    if (!sDoc) continue;

    const rows = [];
    for (const rowEl of sDoc.getElementsByTagNameNS("*", "row")) {
      const arr = [];
      for (const c of rowEl.getElementsByTagNameNS("*", "c")) {
        const ref = c.getAttribute("r");
        const ci = colRefToIndex(ref);
        const type = c.getAttribute("t");
        let val = "";
        if (type === "s") {
          const v = c.getElementsByTagNameNS("*", "v")[0];
          val = v ? sst[parseInt(v.textContent, 10)] ?? "" : "";
        } else if (type === "inlineStr") {
          const ts = c.getElementsByTagNameNS("*", "t");
          for (const t of ts) val += t.textContent || "";
        } else if (type === "b") {
          const v = c.getElementsByTagNameNS("*", "v")[0];
          val = v?.textContent === "1" ? "TRUE" : "FALSE";
        } else {
          const v = c.getElementsByTagNameNS("*", "v")[0];
          val = v ? v.textContent || "" : "";
        }
        if (ci >= 0) {
          while (arr.length <= ci) arr.push("");
          arr[ci] = val;
        } else {
          arr.push(val);
        }
      }
      if (arr.some((x) => String(x).trim() !== "")) rows.push(arr);
    }
    sheets.push({ name, rows });
  }
  return sheets;
}

// =========================================================================
// Excel (.xlsx) Multi-Sheet Writer
// =========================================================================
function xmlEsc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function indexToCol(idx) {
  let s = "";
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function createXlsxBlob(sheets) {
  // sheets: [{ name: string, headers: string[], rows: (string|number|null|undefined)[][] }]
  const safeSheets = sheets.map((sh, i) => ({
    ...sh,
    safeName: String(sh.name || `Sheet${i + 1}`)
      .replace(/[\\/*?:[\]]/g, "_")
      .slice(0, 31),
  }));

  const files = [];
  files.push({
    name: "[Content_Types].xml",
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("\n  ")}
</Types>`,
  });

  files.push({
    name: "_rels/.rels",
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  });

  files.push({
    name: "xl/workbook.xml",
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${safeSheets
      .map((s, i) => `<sheet name="${xmlEsc(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("\n    ")}
  </sheets>
</workbook>`,
  });

  files.push({
    name: "xl/_rels/workbook.xml.rels",
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join("\n  ")}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  });

  // Minimal clean styles: style 0 = default, style 1 = navy bold header
  files.push({
    name: "xl/styles.xml",
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF005AAB"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`,
  });

  safeSheets.forEach((sh, idx) => {
    const allRows = [sh.headers, ...(sh.rows || [])];
    const colCount = sh.headers.length;
    const colsXml = `<cols>${sh.headers
      .map((h, ci) => {
        const maxLen = Math.min(
          42,
          Math.max(12, String(h).length * 2, ...allRows.slice(1, 50).map((r) => String(r[ci] ?? "").length + 2))
        );
        return `<col min="${ci + 1}" max="${ci + 1}" width="${maxLen}" customWidth="1"/>`;
      })
      .join("")}</cols>`;

    const rowsXml = allRows
      .map((row, rIdx) => {
        const rNum = rIdx + 1;
        const cells = Array.from({ length: colCount }, (_, cIdx) => {
          const val = row[cIdx];
          if (val == null || val === "") return "";
          const ref = `${indexToCol(cIdx)}${rNum}`;
          const styleAttr = rIdx === 0 ? ' s="1"' : "";
          if (rIdx > 0 && typeof val === "number" && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${xmlEsc(val)}</t></is></c>`;
        })
          .filter(Boolean)
          .join("");
        return `<row r="${rNum}">${cells}</row>`;
      })
      .join("\n");

    files.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>
    ${rowsXml}
  </sheetData>
</worksheet>`,
    });
  });

  const zipBytes = buildZipStore(files);
  return new Blob([zipBytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

// =========================================================================
// Unified Smart Parser for Excel (.xlsx), CSV, TSV, JSON, Markdown
// =========================================================================
const HEADER_ALIASES = {
  产品型号: "model",
  客户型号: "model",
  日期: "date",
  截至日期: "date",
  观测日期: "date",
  动态类型: "type",
  类型: "type",
  动态摘要: "title",
  标题: "title",
  活动价: "sale",
  促销价: "sale",
  现价: "current",
  售价: "current",
  标价: "current",
  msrp: "msrp",
  信息可靠性: "status",
  状态: "status",
  备注: "source",
  来源: "source",
  "地区 / ZIP Code": "location",
  地区: "location",
  邮编: "location",
  zip: "location",
  链接: "link",
  网址: "link",
  后续行动: "action",
  需求影响: "impact",
  月份: "month",
  订单量: "orders",
  "订单量（台）": "orders",
};

function resolveHeaderKey(rawHeader) {
  const clean = String(rawHeader || "")
    .trim()
    .replace(/\s*\*$/, "")
    .replace(/[（(]美元[）)]$/, "")
    .replace(/[（(]台[）)]$/, "")
    .trim();
  const direct = KEYS.find((k) => k === clean || COLUMNS[k] === clean);
  if (direct) return direct;
  return HEADER_ALIASES[clean] || HEADER_ALIASES[clean.toLowerCase()] || null;
}

export function parseCSVText(raw) {
  const result = [];
  let line = [];
  let cell = "";
  let quoted = false;
  const firstLine = raw.split(/\r?\n/)[0] || "";
  const sep = firstLine.includes("\t") ? "\t" : ",";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') {
      if (quoted && raw[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (quoted || cell === "") {
        quoted = !quoted;
      } else {
        cell += ch;
      }
    } else if (!quoted && (ch === sep || ch === "\r" || ch === "\n")) {
      line.push(cell);
      cell = "";
      if (ch !== sep) {
        if (line.some((z) => z.trim())) result.push(line);
        line = [];
        if (ch === "\r" && raw[i + 1] === "\n") i++;
      }
    } else {
      cell += ch;
    }
  }
  if (quoted) throw new Error("CSV 引号未正确闭合");
  line.push(cell);
  if (line.some((z) => z.trim())) result.push(line);
  return result;
}

function parseMarkdownTable(text) {
  const block = text.split(/^##\s+市场动态\s*$/m)[1]?.split(/^## /m)[0];
  if (!block) throw new Error("未在 Markdown 中找到“## 市场动态”数据表");
  return block
    .trim()
    .split("\n")
    .filter((l) => l.startsWith("|") && !/^\|\s*[:-]/.test(l))
    .map((l) =>
      l
        .trim()
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim().replaceAll("&amp;", "&"))
    );
}

// Convert a 2D sheet matrix into candidate record objects (handles standard tables AND monthly order matrices!)
export function sheetGridToObjects(grid, sheetName = "") {
  if (!grid || grid.length < 2) return [];
  const rawHeaders = grid[0].map((h) => String(h ?? "").trim());
  const mapped = rawHeaders.map(resolveHeaderKey);

  // Special case 1: Monthly Orders Sheet ("月度订单" with model + month + orders)
  if (mapped.includes("model") && mapped.includes("month") && mapped.includes("orders")) {
    return grid.slice(1).map((row) => {
      const obj = Object.fromEntries(mapped.map((h, i) => [h, row[i]]).filter(([h]) => h));
      return {
        id: obj.id || `hist-${String(obj.model || "").toUpperCase()}-${obj.month}`,
        date: today(),
        model: String(obj.model || "").toUpperCase(),
        channel: "未分渠道",
        type: "月度订单",
        title: `${obj.month} 月度订单`,
        status: "已证实",
        month: String(obj.month || "").slice(0, 7),
        orders: obj.orders,
        source: `来自上传工作表《${sheetName || "月度订单"}》${obj.source ? "：" + obj.source : ""}`,
      };
    });
  }

  // Special case 2: Wide "订单量情况" sheet from 大冷柜产品.xlsx (Excel serial dates across columns)
  if (rawHeaders[0]?.includes("客户型号") && rawHeaders.slice(1).some((h) => /^\d{5}$/.test(h))) {
    const out = [];
    for (let r = 1; r < grid.length; r++) {
      const m = String(grid[r][0] || "").trim().toUpperCase();
      if (!MODELS.includes(m)) continue;
      for (let c = 1; c < rawHeaders.length; c++) {
        const dt = excelSerialToDate(rawHeaders[c]);
        const val = grid[r][c];
        if (!dt || val === "" || val == null || Number.isNaN(Number(val))) continue;
        const ym = dt.slice(0, 7);
        out.push({
          id: `hist-${m}-${ym}`,
          date: today(),
          model: m,
          channel: "未分渠道",
          type: "月度订单",
          title: `${ym} 月度订单`,
          status: "已证实",
          month: ym,
          orders: Math.round(Number(val)),
          source: `来自上传工作表《${sheetName || "订单量情况"}》`,
        });
      }
    }
    return out;
  }

  // Standard row-per-record table
  if (!mapped.includes("model")) {
    throw new Error(`工作表“${sheetName || "首表"}”未识别到“型号”列，请下载并使用标准 Excel 模板`);
  }

  return grid.slice(1).map((row) => {
    const obj = {};
    mapped.forEach((key, idx) => {
      if (!key) return;
      let val = row[idx];
      if (["date", "start", "end"].includes(key) && /^\d{5}(\.\d+)?$/.test(String(val || "").trim())) {
        val = excelSerialToDate(val) || val;
      }
      if (val != null && String(val).trim() !== "") obj[key] = val;
    });
    if (!obj.date) obj.date = today();
    if (!obj.type) obj.type = obj.sale != null ? "促销活动" : "价格监测";
    if (!obj.title && obj.model) obj.title = `${String(obj.model).toUpperCase()} 导入记录`;
    if (!obj.source) obj.source = `来自上传文件${sheetName ? `《${sheetName}》` : ""}（${today()}）`;
    return obj;
  });
}

export function validateImportObjects(rawObjects, existingRows, fileName = "") {
  if (!rawObjects.length || rawObjects.length > 2500) {
    throw new Error("每次支持导入 1 至 2,500 条有效记录");
  }
  const fresh = [];
  const changes = [];
  const errors = [];
  let skipped = 0;

  const sig = (r) => JSON.stringify(KEYS.slice(1).map((k) => r[k] ?? ""));
  const knownById = new Map(existingRows.map((r) => [r.id, r]));
  const knownSigs = new Set(existingRows.map(sig));
  const quoteKey = (r) =>
    [r.model, r.date, r.channel, r.location || "", r.sale, r.original, r.current, r.status].join("|");
  const knownQuotes = new Set(existingRows.filter((r) => priceOf(r) != null).map(quoteKey));
  const seenIds = new Set();

  rawObjects.forEach((obj, idx) => {
    try {
      const rec = {};
      for (const [rawK, rawV] of Object.entries(obj)) {
        const key = resolveHeaderKey(rawK) || (KEYS.includes(rawK) ? rawK : null);
        if (!key || rawV == null || String(rawV).trim() === "") continue;
        let val = String(rawV)
          .trim()
          .replace(/^'(?=[=+@\-])/, "");
        if (["date", "start", "end"].includes(key) && /^\d{5}(\.\d+)?$/.test(val)) {
          val = excelSerialToDate(val) || val;
        }
        if (NUM_COLS.includes(key)) {
          const num = Number(val.replace(/[$,¥,\s]/g, ""));
          if (!Number.isNaN(num)) rec[key] = num;
        } else {
          rec[key] = val;
        }
      }

      const hadId = !!rec.id;
      rec.id = rec.id || (crypto.randomUUID ? crypto.randomUUID() : `imp-${Date.now()}-${idx}`);
      rec.model = String(rec.model || "").toUpperCase();
      rec.channel = normalizeChannel(rec.channel);
      rec.status = rec.status || "待核实";
      if (rec.type === "价格变化") rec.type = "价格监测";
      if (!rec.type) rec.type = rec.month ? "月度订单" : rec.sale != null ? "促销活动" : "价格监测";
      if (!rec.date || !dateOK(rec.date)) rec.date = today();
      if (!rec.title) rec.title = `${rec.model} ${rec.type}`;
      if (!rec.source) rec.source = `用户上传导入（${fileName || "本地表格"}）`;

      const err = errorOf(rec);
      if (err) throw new Error(err);
      if (seenIds.has(rec.id)) throw new Error(`记录 ID 重复 (${rec.id})`);
      seenIds.add(rec.id);

      const existing = knownById.get(rec.id);
      if (existing && sig(existing) !== sig(rec)) {
        changes.push(rec);
      } else if (
        knownSigs.has(sig(rec)) ||
        (!hadId && priceOf(rec) != null && knownQuotes.has(quoteKey(rec)))
      ) {
        skipped++;
      } else {
        fresh.push(rec);
      }
      knownSigs.add(sig(rec));
      if (priceOf(rec) != null) knownQuotes.add(quoteKey(rec));
    } catch (e) {
      errors.push(`第 ${idx + 1} 条：${e.message}`);
    }
  });

  return { fresh, changes, skipped, errors, total: rawObjects.length };
}

export async function inspectUploadedFile(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error("文件超过 15 MB 上限，请分批导入");
  const name = file.name;
  const lower = name.toLowerCase();

  if (lower.endsWith(".xlsx")) {
    const sheets = await readXlsxWorkbook(await file.arrayBuffer());
    if (!sheets.length) throw new Error("Excel 工作簿中未发现有效工作表");
    // Pick the smartest default sheet
    const preferred =
      sheets.find((s) => /监测记录|市场动态|价格监控/.test(s.name)) ||
      sheets.find((s) => s.rows[0]?.some((h) => resolveHeaderKey(h) === "model")) ||
      sheets[0];
    return { kind: "xlsx", fileName: name, sheets, defaultSheet: preferred.name };
  }

  if (lower.endsWith(".xls")) {
    throw new Error("检测到旧版二进制 .xls 格式，请在 Excel/WPS 中另存为 .xlsx 或 .csv 后上传");
  }

  const rawText = (await file.text()).replace(/^\ufeff/, "").trim();
  if (lower.endsWith(".json") || rawText.startsWith("[") || rawText.startsWith("{")) {
    const parsed = JSON.parse(rawText);
    const arr = Array.isArray(parsed) ? parsed : parsed.rows || parsed.records;
    if (!Array.isArray(arr)) throw new Error("JSON 文件必须包含记录数组 (rows / records)");
    return { kind: "json", fileName: name, objects: arr };
  }

  const grid = lower.endsWith(".md") ? parseMarkdownTable(rawText) : parseCSVText(rawText);
  return { kind: "table", fileName: name, sheets: [{ name: name, rows: grid }], defaultSheet: name };
}
