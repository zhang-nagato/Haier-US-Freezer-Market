// Multi-format Exporter: Styled Multi-Sheet Excel (.xlsx), CSV, JSON Backup, and Printable Executive HTML Weekly Report
import { esc } from "./icons.js";
import {
  COLUMNS,
  NUM_COLS,
  MODELS,
  byWeek,
  activeChannels,
  day,
  weekLabel,
  today,
  sorted,
  priceOf,
  pctOf,
  usd,
  qty,
  quoteList,
  verified,
  samePair,
  newest,
  weeklyDiff,
  moneyChange,
  findings,
  advice,
} from "./analytics.js";
import { createXlsxBlob } from "./xlsx-engine.js";

const KEYS = Object.keys(COLUMNS);

export function triggerDownload(filename, blobOrText, mime = "text/plain") {
  const blob =
    blobOrText instanceof Blob
      ? blobOrText
      : new Blob([blobOrText], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function buildCSV(rows) {
  const cell = (v) => {
    const s = String(v ?? "");
    return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
  };
  return (
    "\ufeff" +
    [KEYS.map((k) => COLUMNS[k]), ...rows.map((r) => KEYS.map((k) => r[k]))]
      .map((row) => row.map(cell).join(","))
      .join("\r\n") +
    "\r\n"
  );
}

export function exportRecordsXlsx(rows, filename, store = null, week = null) {
  const sheets = [];

  // Sheet 1: Standard Editable Records Table (round-trip re-importable!)
  sheets.push({
    name: "监测记录",
    headers: KEYS.map((k) => COLUMNS[k]),
    rows: rows.map((r) => KEYS.map((k) => (r[k] != null ? r[k] : ""))),
  });

  // Sheet 2: Weekly Channel Price Matrix (if week supplied)
  if (week) {
    const wkRows = byWeek(rows, week);
    const quotes = quoteList(wkRows);
    const chs = activeChannels(wkRows);
    sheets.push({
      name: `报价矩阵-${weekLabel(week)}`,
      headers: ["型号", ...chs, "零售价差(USD)"],
      rows: MODELS.map((m) => {
        const retail = quotes
          .filter((r) => r.model === m && chs.includes(r.channel) && r.channel !== "GE 官网")
          .map((r) => priceOf(r))
          .filter((x) => x != null);
        const spread = retail.length >= 2 ? +(Math.max(...retail) - Math.min(...retail)).toFixed(2) : "";
        return [
          m,
          ...chs.map((c) => {
            const q = quotes.find((r) => samePair(r, m, c));
            return q ? priceOf(q) : "";
          }),
          spread,
        ];
      }),
    });
  }

  // Sheet 3: Product Catalog & VOC Summary
  if (store?.products?.models?.length) {
    sheets.push({
      name: "产品型谱与VOC",
      headers: [
        "型号",
        "品牌",
        "容积(ft³)",
        "厂商MSRP(USD)",
        "ENERGY STAR",
        "冷藏冷冻切换",
        "外形尺寸",
        "评分",
        "去重评论数",
        "低星数",
        "2025订单",
        "2026订单",
        "核心卖点",
        "主要痛点",
      ],
      rows: store.products.models.map((p) => [
        p.model,
        p.brand,
        p.capacityCuFt ?? "",
        p.msrp ?? "",
        p.specs?.energyStar || "",
        p.specs?.convertible || "",
        p.specs?.dimensions || "",
        p.voc?.rating ?? "",
        p.voc?.totalReviews ?? "",
        p.voc?.lowStarCount ?? "",
        p.orderTotals?.["2025"] ?? "",
        p.orderTotals?.["2026"] ?? "",
        p.sellingPoints || "",
        p.voc?.painPoints || "",
      ]),
    });
  }

  const blob = createXlsxBlob(sheets);
  triggerDownload(filename.endsWith(".xlsx") ? filename : filename + ".xlsx", blob);
}

export function exportTemplateXlsx() {
  const sampleRow = [
    "",
    today(),
    "FCM16SLWW",
    "Home Depot",
    "促销活动",
    "FCM16SLWW 示例优惠报价（上传前请替换为实际数据）",
    "已证实",
    999,
    881,
    "",
    "",
    "60601",
    "示例：单品直降 $118",
    today(),
    day(today(), 7),
    "",
    "",
    "",
    "",
    "填写说明：新记录ID留空；若需修改已有记录，请保留原记录ID并勾选覆盖。",
    "https://www.homedepot.com/p/GE-Garage-Ready-15-7-cu-ft-Manual-Defrost-Chest-Freezer-in-White-FCM16SLWW/305143876",
    "",
    "",
  ];
  const blob = createXlsxBlob([
    {
      name: "监测记录",
      headers: KEYS.map((k) => COLUMNS[k]),
      rows: [sampleRow],
    },
  ]);
  triggerDownload("Haier美国冷柜监测导入模板.xlsx", blob);
}

export function buildExecutiveReportHTML(rows, week, store) {
  const items = byWeek(rows, week);
  const quotes = quoteList(items);
  const end = day(week, 6);
  const entries = sorted(items);
  const chs = activeChannels(items);
  const facts = findings(items, week, rows);
  const compared = weeklyDiff(rows, week);
  const heading = `Haier US Freezer Market · 美国卧式冷柜市场周报 (${weekLabel(week)})`;

  const money = (r) =>
    r ? esc(usd(priceOf(r))) + (pctOf(r) > 0 ? ` <del>${esc(usd(r.original))}</del>` : "") : "—";

  const srcLink = (r) =>
    r.link ? `<a rel="noreferrer" href="${esc(r.link)}">${esc(r.channel)}</a>` : esc(r.channel);

  const orders = newest(
    rows.filter((r) => verified(r) && r.type === "月度订单" && r.month && r.orders != null && r.date <= end),
    (r) => r.month + r.model + r.channel
  );
  const months = Array.from(new Set(orders.map((r) => r.month))).sort().slice(-12);

  const news = (store?.market?.news || []).slice(0, 5);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(heading)}</title>
<style>
  body{max-width:1040px;margin:auto;padding:32px 24px;color:#0f1b2d;font:14.5px/1.65 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#fff}
  header{border-top:5px solid #005aab;padding-top:16px;margin-bottom:24px}
  h1{font-size:24px;margin:0 0 6px;letter-spacing:-0.02em}
  .meta{color:#64748b;font-size:13px}
  h2{font-size:17px;border-bottom:2px solid #e2e8f0;padding-bottom:6px;margin:28px 0 12px;color:#005aab}
  table{width:100%;border-collapse:collapse;font-size:13px;margin:10px 0}
  th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e2e8f0}
  th{background:#f4f7fb;font-weight:700;color:#334155}
  del{color:#94a3b8;font-size:12px}
  a{color:#005aab;text-decoration:none}
  .card{background:#f8fafd;border:1px solid #e2e8f0;border-radius:10px;padding:12px 15px;margin:8px 0;break-inside:avoid}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  @media print{body{padding:12px;font-size:12px} .grid{grid-template-columns:1fr 1fr}}
</style>
</head>
<body>
<header>
  <h1>${esc(heading)}</h1>
  <div class="meta">报告周期：${week} 至 ${end} · 收录观察 ${items.length} 条 · 已证实有效报价 ${quotes.length} 条 · 生成于 ${today()}</div>
</header>

<h2>一、本周重点变化</h2>
${facts.map((f) => `<div class="card"><b>${esc(f.title)}</b><br>${esc(f.body)}</div>`).join("") || "<p>暂无本周重点变化</p>"}

<h2>二、10 款核心型号全渠道报价矩阵（USD / 台）</h2>
<table>
  <thead><tr><th>型号</th>${chs.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
  <tbody>
    ${MODELS.map(
      (m) =>
        `<tr><td><b>${m}</b></td>${chs
          .map((c) => `<td>${money(quotes.find((r) => samePair(r, m, c)))}</td>`)
          .join("")}</tr>`
    ).join("")}
  </tbody>
</table>

<h2>三、与上周自动采价对比</h2>
<p>${esc(compared.summary)}</p>
<table>
  <thead><tr><th>型号</th><th>渠道</th><th>上周</th><th>本周</th><th>变化</th><th>口径</th><th>说明</th></tr></thead>
  <tbody>
    ${compared.items
      .filter((v) => verified(v.r))
      .map(
        (v) => `<tr>
          <td><b>${esc(v.r.model)}</b></td>
          <td>${srcLink(v.r)}</td>
          <td>${v.previous != null ? usd(v.previous) : "—"}</td>
          <td><b>${v.current != null ? usd(v.current) : v.r.msrp ? "MSRP " + usd(v.r.msrp) : "—"}</b></td>
          <td>${v.delta != null ? moneyChange(v.delta) : "—"}</td>
          <td>${esc(v.kind)}</td>
          <td>${esc(v.promo)}</td>
        </tr>`
      )
      .join("")}
  </tbody>
</table>

<h2>四、经营与库存建议（推测）</h2>
<div class="grid">
  ${advice(rows, week).map((a) => `<div class="card"><b>${esc(a.title)}</b><br>${esc(a.text)}</div>`).join("")}
</div>

${
  news.length
    ? `<h2>五、美国冷柜市场近期快讯</h2>${news
        .map((n) => `<div class="card"><b>[${esc(n.category)}] ${esc(n.title)}</b> <small>(${esc(n.date)} · ${esc(n.source)})</small><br>${esc(n.summary)}</div>`)
        .join("")}`
    : ""
}

${
  months.length
    ? `<h2>六、近 12 个月台账订单参考（台）</h2>
      <table><thead><tr><th>月份</th><th>涵盖型号</th><th>合计订单量</th></tr></thead><tbody>
      ${months
        .map((m) => {
          const rs = orders.filter((r) => r.month === m);
          return `<tr><td>${m}</td><td>${new Set(rs.map((r) => r.model)).size} 款</td><td><b>${qty(rs.reduce((s, r) => s + r.orders, 0))}</b></td></tr>`;
        })
        .join("")}
      </tbody></table>`
    : ""
}

<h2>七、本周监测明细与依据</h2>
${entries
  .map(
    (r) => `<div class="card">
      <b>${esc(r.title)}</b> · ${srcLink(r)} · ${esc(r.model)} · <em>${esc(r.status)}</em><br>
      <small>截至 ${esc(r.date)} · ${esc(
        [
          r.type,
          r.location,
          r.promotion,
          ...NUM_COLS.filter((k) => r[k] != null).map(
            (k) => `${COLUMNS[k]} ${["units", "stock", "orders"].includes(k) ? qty(r[k]) + " 台" : usd(r[k])}`
          ),
        ]
          .filter(Boolean)
          .join(" · ")
      )}</small>
      <p style="margin:6px 0 0">${esc(r.source)}</p>
    </div>`
  )
  .join("")}
</body>
</html>`;
}
