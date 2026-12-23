// Bespoke high-DPI interactive SVG chart library (zero external dependencies)
import { esc } from "./icons.js";
import {
  MODELS,
  CHANNELS,
  CHANNEL_META,
  brandOf,
  capacityOf,
  priceOf,
  verified,
  usd,
  qty,
  quoteList,
  byWeek,
  samePair,
  newest,
  activeChannels,
  day,
  shortDay,
} from "./analytics.js";

const toDays = (s) => Date.parse(s) / 86400000;

export function renderChannelBadge(name, showLogo = false) {
  const meta = CHANNEL_META[name] || { color: "#64748b", logo: "" };
  if (showLogo && meta.logo) {
    return `<span class="ch-chip"><span class="ch-logo-box"><img src="${meta.logo}" alt="${esc(name)}" /></span>${esc(name)}</span>`;
  }
  return `<span class="ch-chip"><span class="ch-dot" style="background:${meta.color}"></span>${esc(name)}</span>`;
}

export function renderStatusBadge(status) {
  const cls = status === "已证实" ? "good" : status === "推测" ? "guess" : "wait";
  return `<span class="badge ${cls}">${esc(status)}</span>`;
}

export function renderModelCell(model, small = false) {
  if (!MODELS.includes(model)) return `<span class="model-cell"><strong>全型号</strong></span>`;
  const brand = brandOf(model);
  const cap = capacityOf(model);
  return `
    <span class="model-cell">
      ${small ? "" : `<img class="model-thumb" loading="lazy" src="./assets/products/${esc(model)}.jpg" alt="${esc(model)}" />`}
      <span>
        <strong>${esc(model)}</strong>
        <small>${esc(brand)} · ${cap} ft³</small>
      </span>
    </span>
  `;
}

// =========================================================================
// 1. Price Chart (Mode 0: Grouped Channel Comparison Bars | Mode 1: Multi-Week Trend Lines)
// =========================================================================
export function buildPriceChartHTML({
  rows,
  week,
  mode = 0, // 0 = compare, 1 = trend
  group = "GE",
  selectedModel = "FCM16SLWW",
  channelFilter = "",
  range = "近 12 周",
  includePending = false,
  mutedChannels = [],
  msrpValue = null,
  chartId = "main-price-chart",
  height = 290,
}) {
  const isTrend = mode === 1;
  const end = day(week, 6);
  const weeksNum = range === "全部历史" ? 999 : parseInt(range.replace(/\D/g, ""), 10) || 12;
  const from = range === "全部历史" ? "" : day(end, 1 - 7 * weeksNum);

  const series = isTrend
    ? newest(
        rows.filter(
          (r) =>
            r.model === selectedModel &&
            priceOf(r) != null &&
            r.date <= end &&
            (!from || r.date >= from) &&
            (verified(r) || includePending)
        ),
        (r) => r.channel + "@" + r.date
      )
    : quoteList(byWeek(rows, week));

  const avail = (channelFilter ? [channelFilter] : activeChannels(series)).filter((c) =>
    isTrend
      ? series.some((r) => r.channel === c)
      : series.some((r) => brandOf(r.model) === group && r.channel === c)
  );
  const shown = avail.every((c) => mutedChannels.includes(c))
    ? avail
    : avail.filter((c) => !mutedChannels.includes(c));
  const visible = series.filter((r) => shown.includes(r.channel));

  const cats = isTrend
    ? Array.from(new Set(visible.map((r) => r.date))).sort()
    : MODELS.filter((m) => brandOf(m) === group).sort((a, b) => capacityOf(a) - capacityOf(b));

  const matrix = cats.map((v) =>
    shown.map((c) => visible.find((r) => (isTrend ? r.date === v && r.channel === c : samePair(r, v, c))))
  );

  const amounts = matrix
    .flat()
    .map((r) => priceOf(r))
    .filter((x) => x != null);
  if (isTrend && msrpValue != null && amounts.length) amounts.push(msrpValue);

  const legendHTML = `
    <div class="chart-legend">
      <div class="legend-items">
        ${avail
          .map(
            (c) => `
          <button type="button" class="legend-btn ${!shown.includes(c) ? "muted" : ""}" data-chart-toggle="${esc(c)}" data-chart-id="${esc(chartId)}">
            ${renderChannelBadge(c, false)}
          </button>`
          )
          .join("")}
        ${
          isTrend && msrpValue != null
            ? `<span class="legend-btn" style="cursor:default;border-style:dashed"><span style="width:12px;border-top:2px dashed var(--ink-muted)"></span>MSRP ${usd(msrpValue)}</span>`
            : ""
        }
      </div>
      <small class="text-muted">单位：美元 (USD) · 点击数据点查看依据</small>
    </div>
  `;

  if (!amounts.length) {
    return (
      legendHTML +
      `<div class="empty-state"><strong>${isTrend ? "所选时间范围内暂无可绘制报价" : "该周暂无已证实零售报价"}</strong><small>${
        isTrend ? "可切换型号、延长时间范围或勾选“含未核实采价”" : "请切换其他周次或品牌"
      }</small></div>`
    );
  }

  const maxV = Math.max(...amounts, 1);
  const minV = Math.min(...amounts, maxV);
  const step = isTrend
    ? Math.max(20, Math.ceil((maxV - minV) / 4 / 10) * 10)
    : Math.max(50, Math.ceil(maxV / 5 / 50) * 50);
  const yMin = isTrend ? Math.max(0, Math.floor((minV - step * 0.6) / 10) * 10) : 0;
  const yMax = Math.ceil((maxV + step * 0.35) / step) * step;
  const tickCount = 5;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => Math.round(yMin + ((yMax - yMin) * i) / tickCount));

  const W = 760;
  const H = height;
  const padL = 56;
  const padR = 22;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yPos = (val) => padT + plotH - ((val - yMin) / (yMax - yMin || 1)) * plotH;
  const xPos = (i) => {
    if (!isTrend) return padL + ((i + 0.5) / cats.length) * plotW;
    if (cats.length === 1) return padL + plotW / 2;
    const t0 = toDays(cats[0]);
    const tN = toDays(cats[cats.length - 1]);
    return padL + 20 + ((toDays(cats[i]) - t0) / (tN - t0 || 1)) * (plotW - 40);
  };

  let svgBody = "";

  // Horizontal grid lines + Y labels
  for (const val of yTicks) {
    const y = yPos(val);
    svgBody += `
      <line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="var(--border-subtle)" stroke-width="1" />
      <text x="${padL - 10}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--ink-muted)">$${val.toLocaleString("en-US")}</text>
    `;
  }

  // MSRP dashed reference line in trend mode
  if (isTrend && msrpValue != null && msrpValue >= yMin && msrpValue <= yMax) {
    const my = yPos(msrpValue);
    svgBody += `
      <line x1="${padL}" x2="${W - padR}" y1="${my}" y2="${my}" stroke="var(--ink-faint)" stroke-width="1.5" stroke-dasharray="6 4" />
      <text x="${W - padR}" y="${my - 5}" text-anchor="end" font-size="10.5" font-weight="600" fill="var(--ink-muted)">MSRP ${usd(msrpValue)}</text>
    `;
  }

  if (!isTrend) {
    // Grouped bar chart
    const groupW = (plotW / cats.length) * 0.72;
    const barGap = 4;
    const barW = Math.min(34, Math.max(10, (groupW - barGap * (shown.length - 1)) / Math.max(1, shown.length)));
    const totalW = barW * shown.length + barGap * Math.max(0, shown.length - 1);

    cats.forEach((m, i) => {
      const cx = xPos(i);
      const startX = cx - totalW / 2;
      const tipRows = [];
      matrix[i].forEach((r, j) => {
        const ch = shown[j];
        const color = CHANNEL_META[ch]?.color || "#2563eb";
        const val = priceOf(r);
        const bx = startX + j * (barW + barGap);
        if (r && val != null) {
          const by = yPos(val);
          const bh = Math.max(2, yPos(yMin) - by);
          tipRows.push({ ch, val, color, pending: !verified(r) });
          svgBody += `
            <rect class="chart-bar-hit" data-record-id="${esc(r.id)}" x="${bx}" y="${by}" width="${barW}" height="${bh}" rx="5" fill="${color}" opacity="0.92" style="cursor:pointer;transition:opacity 0.14s" />
            ${
              shown.length <= 3
                ? `<text x="${bx + barW / 2}" y="${by - 5}" text-anchor="middle" font-size="10" font-weight="650" fill="var(--ink-secondary)">${Math.round(val)}</text>`
                : ""
            }
          `;
        } else {
          svgBody += `<rect x="${bx}" y="${yPos(yMin) - 3}" width="${barW}" height="3" rx="1.5" fill="var(--border-subtle)" />`;
        }
      });

      // Hover hit zone per model group
      const payload = encodeURIComponent(
        JSON.stringify({
          head: `${m} (${capacityOf(m)} ft³)`,
          rows: tipRows,
        })
      );
      svgBody += `
        <rect class="chart-hover-zone" data-tip="${payload}" data-cx="${cx}" x="${cx - plotW / cats.length / 2}" y="${padT}" width="${plotW / cats.length}" height="${plotH}" fill="transparent" style="pointer-events:none" />
        <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11.5" font-weight="650" fill="var(--ink-secondary)">${esc(m)}</text>
      `;
    });
  } else {
    // Trend lines per channel
    shown.forEach((ch, j) => {
      const color = CHANNEL_META[ch]?.color || "#2563eb";
      const pts = matrix.map((row, i) => ({ r: row[j], i })).filter((p) => p.r && priceOf(p.r) != null);
      for (let k = 1; k < pts.length; k++) {
        const p1 = pts[k - 1];
        const p2 = pts[k];
        const dashed = !(verified(p1.r) && verified(p2.r) && toDays(cats[p2.i]) - toDays(cats[p1.i]) <= 8);
        svgBody += `
          <line x1="${xPos(p1.i)}" y1="${yPos(priceOf(p1.r))}" x2="${xPos(p2.i)}" y2="${yPos(priceOf(p2.r))}"
            stroke="${color}" stroke-width="2.6" stroke-linecap="round" ${dashed ? 'stroke-dasharray="5 5"' : ""} />
        `;
      }
    });

    // Data points + X axis labels
    let lastLabelX = -999;
    cats.forEach((d, i) => {
      const cx = xPos(i);
      const tipRows = [];
      matrix[i].forEach((r, j) => {
        if (!r || priceOf(r) == null) return;
        const ch = shown[j];
        const color = CHANNEL_META[ch]?.color || "#2563eb";
        const val = priceOf(r);
        const cy = yPos(val);
        tipRows.push({ ch, val, color, pending: !verified(r) });
        svgBody += `
          <circle class="chart-pt-hit" data-record-id="${esc(r.id)}" cx="${cx}" cy="${cy}" r="5.5"
            fill="${verified(r) ? color : "var(--bg-surface)"}" stroke="${color}" stroke-width="2.5" style="cursor:pointer" />
        `;
      });

      if (i === 0 || i === cats.length - 1 || cx - lastLabelX >= 68) {
        if (i === cats.length - 1 && cx - lastLabelX < 44) {
          // skip overlap
        } else {
          lastLabelX = cx;
          svgBody += `<text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--ink-muted)">${esc(shortDay(d))}</text>`;
        }
      }
    });
  }

  // Interactive column overlays for smooth hover tooltip
  const tipColumns = cats.map((cat, i) => {
    const cx = xPos(i);
    const tipRows = shown
      .map((ch, j) => {
        const r = matrix[i][j];
        if (!r || priceOf(r) == null) return null;
        return {
          ch,
          val: priceOf(r),
          orig: r.original,
          color: CHANNEL_META[ch]?.color || "#2563eb",
          pending: !verified(r),
          id: r.id,
        };
      })
      .filter(Boolean);
    return {
      cx,
      head: isTrend ? `${selectedModel} · ${cat}` : `${cat} (${capacityOf(cat)} ft³)`,
      rows: tipRows,
    };
  });

  const dataAttr = esc(JSON.stringify(tipColumns));

  return `
    ${legendHTML}
    <div class="chart-canvas-wrap" data-interactive-chart="${esc(chartId)}" data-points="${dataAttr}" data-vb-w="${W}">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="渠道价格图表">
        <line class="chart-crosshair" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="var(--brand)" stroke-width="1" stroke-dasharray="3 3" opacity="0" />
        ${svgBody}
      </svg>
      <div class="chart-tooltip"></div>
    </div>
  `;
}

// =========================================================================
// 2. YoY Monthly Order Seasonality Chart (2025 vs 2026)
// =========================================================================
export function buildOrderSeasonalityChartHTML(rows, modelFilter = "", week = "2026-12-21") {
  const end = day(week, 6);
  const eligible = rows.filter(
    (r) =>
      r.type === "月度订单" &&
      r.orders != null &&
      r.month &&
      verified(r) &&
      (!modelFilter || r.model === modelFilter)
  );
  const latest = newest(eligible, (r) => `${r.month}-${r.model}-${r.channel}`);
  const years = Array.from(new Set(latest.map((r) => r.month.slice(0, 4))))
    .sort()
    .reverse()
    .slice(0, 2);

  if (!years.length) {
    return `<div class="empty-state"><strong>暂无可用月度订单数据</strong></div>`;
  }

  const seriesByYear = years.map((y) =>
    Array.from({ length: 12 }, (_, mIdx) => {
      const prefix = `${y}-${String(mIdx + 1).padStart(2, "0")}`;
      const matched = latest.filter((r) => r.month === prefix);
      if (!matched.length) return null;
      return {
        month: prefix,
        value: matched.reduce((sum, r) => sum + r.orders, 0),
        partial: matched.some((r) => (r.source || "").includes("尚未确认结月")) || prefix >= end.slice(0, 7),
        rows: matched,
      };
    })
  );

  const allVals = seriesByYear
    .flat()
    .filter(Boolean)
    .map((x) => x.value);
  const maxVal = Math.max(...allVals, 100);
  const stepUnit = modelFilter ? 100 : 1000;
  const yMax = Math.ceil((maxVal * 1.12) / stepUnit) * stepUnit;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f));

  const W = 700;
  const H = 260;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xPos = (mIdx) => padL + ((mIdx + 0.5) / 12) * plotW;
  const yPos = (v) => padT + plotH - (v / (yMax || 1)) * plotH;

  const palette = ["#005aab", "#10b981"];
  let svg = "";

  for (const v of yTicks) {
    const y = yPos(v);
    svg += `
      <line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="var(--border-subtle)" />
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--ink-muted)">${qty(v)}</text>
    `;
  }

  // Area under latest year + lines
  seriesByYear.forEach((arr, yi) => {
    const color = palette[yi] || "#6366f1";
    const pts = arr.map((pt, i) => (pt ? { ...pt, i } : null)).filter(Boolean);
    if (yi === 0 && pts.length > 1) {
      const areaD =
        `M ${xPos(pts[0].i)} ${yPos(0)} ` +
        pts.map((p) => `L ${xPos(p.i)} ${yPos(p.value)}`).join(" ") +
        ` L ${xPos(pts[pts.length - 1].i)} ${yPos(0)} Z`;
      svg += `<path d="${areaD}" fill="${color}" opacity="0.08" />`;
    }
    for (let k = 1; k < pts.length; k++) {
      const p1 = pts[k - 1];
      const p2 = pts[k];
      svg += `<line x1="${xPos(p1.i)}" y1="${yPos(p1.value)}" x2="${xPos(p2.i)}" y2="${yPos(p2.value)}"
        stroke="${color}" stroke-width="2.6" stroke-linecap="round" ${p1.partial || p2.partial ? 'stroke-dasharray="5 4"' : ""} />`;
    }
    for (const p of pts) {
      svg += `<circle class="order-pt-hit" data-order-month="${esc(p.month)}" cx="${xPos(p.i)}" cy="${yPos(p.value)}" r="4.8"
        fill="${p.partial ? "var(--bg-surface)" : color}" stroke="${color}" stroke-width="2.3" style="cursor:pointer" />`;
    }
  });

  for (let m = 0; m < 12; m++) {
    svg += `<text x="${xPos(m)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--ink-muted)">${m + 1}月</text>`;
  }

  const tipColumns = Array.from({ length: 12 }, (_, m) => ({
    cx: xPos(m),
    head: `${m + 1} 月订单对比`,
    rows: years
      .map((y, yi) => {
        const pt = seriesByYear[yi][m];
        if (!pt) return null;
        return {
          ch: `${y} 年${pt.partial ? " (未结月)" : ""}`,
          valText: `${qty(pt.value)} 台`,
          color: palette[yi],
        };
      })
      .filter(Boolean),
  }));

  const totals = years.map((y, yi) => ({
    y,
    color: palette[yi],
    sum: seriesByYear[yi].reduce((acc, p) => acc + (p?.value || 0), 0),
  }));

  return `
    <div class="chart-legend">
      <div class="legend-items">
        ${totals
          .map(
            (t) => `
          <span class="legend-btn" style="cursor:default">
            <span class="ch-dot" style="background:${t.color}"></span>
            ${t.y} 年 · <b>${qty(t.sum)}</b> 台
          </span>`
          )
          .join("")}
      </div>
      <small class="text-muted">${modelFilter || "10 款合计"} · 虚线/空心表示未结月</small>
    </div>
    <div class="chart-canvas-wrap" data-interactive-chart="orders-chart" data-points="${esc(JSON.stringify(tipColumns))}" data-vb-w="${W}">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        <line class="chart-crosshair" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="var(--brand)" stroke-width="1" stroke-dasharray="3 3" opacity="0" />
        ${svg}
      </svg>
      <div class="chart-tooltip"></div>
    </div>
  `;
}

// =========================================================================
// 3. Price Range Dumbbell Chart (Retail Min–Max vs MSRP across all 10 models)
// =========================================================================
export function buildDumbbellChartHTML(rows, products, week) {
  const quotes = quoteList(byWeek(rows, week));
  const items = (products?.models || []).map((p) => {
    const qs = quotes.filter((r) => r.model === p.model && r.channel !== "GE 官网");
    const prices = qs.map((r) => priceOf(r)).filter((x) => x != null);
    const minP = prices.length ? Math.min(...prices) : null;
    const maxP = prices.length ? Math.max(...prices) : null;
    return { model: p.model, brand: p.brand, cap: p.capacityCuFt, msrp: p.msrp, minP, maxP, quotes: qs };
  });

  const allP = items.flatMap((x) => [x.msrp, x.minP, x.maxP]).filter((v) => v != null);
  const maxVal = Math.max(...allP, 1300);
  const xMax = Math.ceil(maxVal / 200) * 200;

  const W = 760;
  const rowH = 34;
  const padL = 108;
  const padR = 40;
  const padT = 16;
  const padB = 28;
  const H = padT + padB + items.length * rowH;
  const plotW = W - padL - padR;
  const xPos = (v) => padL + (v / xMax) * plotW;

  let svg = "";
  for (let v = 0; v <= xMax; v += 200) {
    const x = xPos(v);
    svg += `
      <line x1="${x}" x2="${x}" y1="${padT}" y2="${H - padB}" stroke="var(--border-subtle)" />
      <text x="${x}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--ink-muted)">$${v}</text>
    `;
  }

  items.forEach((it, idx) => {
    const y = padT + (idx + 0.5) * rowH;
    svg += `<text x="${padL - 10}" y="${y + 4}" text-anchor="end" font-size="11.5" font-weight="650" fill="var(--ink-primary)">${esc(it.model)}</text>`;

    // Line from min retail to MSRP
    if (it.minP != null && it.msrp != null) {
      svg += `<line x1="${xPos(it.minP)}" x2="${xPos(it.msrp)}" y1="${y}" y2="${y}" stroke="var(--border-strong)" stroke-width="2" stroke-dasharray="3 3" />`;
    }
    if (it.minP != null && it.maxP != null && it.maxP > it.minP) {
      svg += `<line x1="${xPos(it.minP)}" x2="${xPos(it.maxP)}" y1="${y}" y2="${y}" stroke="var(--brand)" stroke-width="4" stroke-linecap="round" />`;
    }
    if (it.msrp != null) {
      svg += `<rect x="${xPos(it.msrp) - 4}" y="${y - 4}" width="8" height="8" rx="1.5" fill="var(--bg-surface)" stroke="var(--ink-muted)" stroke-width="2"><title>${it.model} MSRP ${usd(it.msrp)}</title></rect>`;
    }
    for (const q of it.quotes) {
      const col = CHANNEL_META[q.channel]?.color || "#2563eb";
      const qx = xPos(priceOf(q));
      svg += `<circle class="chart-pt-hit" data-record-id="${esc(q.id)}" cx="${qx}" cy="${y}" r="5" fill="${col}" stroke="var(--bg-surface)" stroke-width="1.5" style="cursor:pointer"><title>${q.model} · ${q.channel}: ${usd(priceOf(q))}</title></circle>`;
    }
    if (it.minP != null) {
      const lblX = Math.max(xPos(it.maxP || it.minP), xPos(it.msrp || 0)) + 10;
      const disc = it.msrp ? Math.round(((it.msrp - it.minP) / it.msrp) * 100) : 0;
      svg += `<text x="${Math.min(W - 6, lblX)}" y="${y + 4}" font-size="10.5" font-weight="650" fill="var(--good-ink)">${disc > 0 ? `-${disc}%` : ""}</text>`;
    }
  });

  return `
    <div class="chart-legend">
      <div class="legend-items">
        ${CHANNELS.slice(0, 3)
          .map((c) => `<span class="legend-btn" style="cursor:default">${renderChannelBadge(c)}</span>`)
          .join("")}
        <span class="legend-btn" style="cursor:default"><span style="width:9px;height:9px;border:2px solid var(--ink-muted);display:inline-block;border-radius:2px"></span>厂商 MSRP</span>
      </div>
      <small class="text-muted">实线为零售渠道价差区间 · 虚线为较 MSRP 折让幅度</small>
    </div>
    <div class="chart-canvas-wrap">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">${svg}</svg>
    </div>
  `;
}

// Wire mousemove hover tooltip behavior on any chart rendered into `container`
export function bindInteractiveCharts(container, onRecordClick, onOrderMonthClick) {
  container.querySelectorAll("[data-interactive-chart]").forEach((wrap) => {
    const svg = wrap.querySelector("svg");
    const tip = wrap.querySelector(".chart-tooltip");
    const cross = wrap.querySelector(".chart-crosshair");
    if (!svg || !tip) return;
    let points = [];
    try {
      points = JSON.parse(wrap.dataset.points || "[]");
    } catch {
      return;
    }
    if (!points.length) return;
    const vbW = Number(wrap.dataset.vbW) || 760;

    svg.addEventListener("mousemove", (ev) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const mx = ((ev.clientX - rect.left) / rect.width) * vbW;
      let nearest = points[0];
      let bestDist = Infinity;
      for (const p of points) {
        const d = Math.abs(p.cx - mx);
        if (d < bestDist) {
          bestDist = d;
          nearest = p;
        }
      }
      if (!nearest || !nearest.rows.length) {
        tip.classList.remove("visible");
        if (cross) cross.setAttribute("opacity", "0");
        return;
      }
      if (cross) {
        cross.setAttribute("x1", nearest.cx);
        cross.setAttribute("x2", nearest.cx);
        cross.setAttribute("opacity", "0.65");
      }
      tip.innerHTML = `
        <div class="tt-head">${esc(nearest.head)}</div>
        ${nearest.rows
          .map(
            (r) => `
          <div class="tt-row">
            <span class="row tight"><span class="ch-dot" style="background:${r.color}"></span>${esc(r.ch)}</span>
            <b>${r.valText || (r.pending ? "≈ " : "") + usd(r.val)}</b>
          </div>`
          )
          .join("")}
      `;
      const pctX = (nearest.cx / vbW) * 100;
      if (pctX > 58) {
        tip.style.left = "auto";
        tip.style.right = `${Math.max(2, 100 - pctX + 3)}%`;
      } else {
        tip.style.right = "auto";
        tip.style.left = `${Math.max(2, pctX + 3)}%`;
      }
      tip.style.top = "12px";
      tip.classList.add("visible");
    });

    svg.addEventListener("mouseleave", () => {
      tip.classList.remove("visible");
      if (cross) cross.setAttribute("opacity", "0");
    });
  });

  if (onRecordClick) {
    container.querySelectorAll("[data-record-id]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onRecordClick(el.dataset.recordId);
      });
    });
  }
  if (onOrderMonthClick) {
    container.querySelectorAll("[data-order-month]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onOrderMonthClick(el.dataset.orderMonth);
      });
    });
  }
}
