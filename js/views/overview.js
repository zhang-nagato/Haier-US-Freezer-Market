// Tab 1: Executive Weekly Overview
import { icon, esc } from "../icons.js";
import {
  MODELS,
  CHANNELS,
  MARKET_CHANNELS,
  brandOf,
  priceOf,
  pctOf,
  verified,
  usd,
  qty,
  quoteList,
  byWeek,
  samePair,
  activeChannels,
  sorted,
  day,
  shortDay,
  weeklyDiff,
  moneyChange,
  findings,
  advice,
} from "../analytics.js";
import {
  buildPriceChartHTML,
  renderChannelBadge,
  renderModelCell,
  renderStatusBadge,
} from "../charts.js";

export function renderOverview(state, store) {
  const rows = store.rows;
  const week = state.week;
  const wkRows = byWeek(rows, week);
  const quotes = quoteList(wkRows);
  const monitoredModels = MODELS.filter((m) => wkRows.some((r) => r.model === m));
  const activeShops = CHANNELS.filter((c) => wkRows.some((r) => r.channel === c));
  const retailCount = activeShops.filter((c) => c !== "GE 官网").length;
  const discounts = quotes.filter((r) => pctOf(r) > 0).sort((a, b) => pctOf(b) - pctOf(a));
  const topDisc = discounts[0];

  const found = findings(wkRows, week, rows);
  const diff = weeklyDiff(rows, week);
  const batch = store.batches.find((b) => b.week === week);
  const batchTime = batch?.saved
    ? new Date(Date.parse(batch.saved) + 8 * 3600000).toISOString().slice(5, 16).replace("T", " ").replace("-", "/")
    : "";

  const kpis = [
    {
      idx: 0,
      label: "本周监测型号",
      value: qty(monitoredModels.length),
      unit: "款",
      sub: `GE ${monitoredModels.filter((m) => brandOf(m) === "GE").length} 款 · Hotpoint ${monitoredModels.filter((m) => brandOf(m) === "Hotpoint").length} 款`,
      ico: "box",
      accent: "#005aab",
      soft: "var(--brand-soft)",
    },
    {
      idx: 1,
      label: "覆盖主力渠道",
      value: qty(activeShops.length),
      unit: "个",
      sub: `${retailCount} 个零售平台${activeShops.length > retailCount ? " + GE 官网" : ""}`,
      ico: "store",
      accent: "#f96302",
      soft: "rgba(249, 99, 2, 0.11)",
    },
    {
      idx: 2,
      label: "已证实促销报价",
      value: qty(discounts.length),
      unit: "条",
      sub: `涉及 ${new Set(discounts.map((r) => r.model)).size} 款型号 · 总有效报价 ${quotes.length} 条`,
      ico: "tag",
      accent: "#059669",
      soft: "var(--good-bg)",
    },
    {
      idx: 3,
      label: "本周最高降幅",
      value: topDisc ? pctOf(topDisc).toFixed(1) : "—",
      unit: topDisc ? "%" : "",
      sub: topDisc ? `${topDisc.model} · ${topDisc.channel} (${usd(topDisc.sale)})` : "缺少可比原价",
      ico: "down",
      accent: "#7c3aed",
      soft: "var(--guess-bg)",
    },
  ];

  // Filter WoW diff rows
  const wowFilter = state.wowFilter || "全部";
  const wowModel = state.wowModel || "";
  const wowChannel = state.wowChannel || "";
  const wowRows = diff.items.filter(
    (v) =>
      (!wowModel || v.r.model === wowModel) &&
      (!wowChannel || v.r.channel === wowChannel) &&
      (wowFilter === "全部" ||
        (wowFilter === "价格变化" && v.delta != null && v.delta !== 0) ||
        (wowFilter === "促销信息" && v.promo !== "—" && verified(v.r)) ||
        v.kind === wowFilter)
  );

  // Filter Matrix rows
  const mf = state.matrixFilter;
  const matrixChannels = mf.channel ? [mf.channel] : activeChannels(wkRows);
  const matrixModels = MODELS.filter(
    (m) =>
      (!mf.brand || brandOf(m) === mf.brand) &&
      (!mf.query || m.includes(mf.query.toUpperCase().trim())) &&
      (!mf.onlySale || quotes.some((r) => r.model === m && matrixChannels.includes(r.channel) && pctOf(r) > 0))
  );

  const selectedProd = store.products?.models?.find((p) => p.model === state.selectedModel);

  return `
    <!-- KPI Bento Cards -->
    <section class="kpi-grid">
      ${kpis
        .map(
          (k) => `
        <button class="kpi-card" style="--kpi-accent:${k.accent};--kpi-soft:${k.soft}" data-kpi-click="${k.idx}">
          <div class="kpi-top">
            <span>${k.label}</span>
            <span class="kpi-icon">${icon(k.ico, 17)}</span>
          </div>
          <div class="kpi-value">${k.value}<em>${k.unit}</em></div>
          <div class="kpi-sub">
            <span>${esc(k.sub)}</span>
            ${icon("chevRight", 14)}
          </div>
        </button>`
        )
        .join("")}
    </section>

    <!-- Chart + Weekly Highlights -->
    <section class="grid-2-1">
      <div class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>${state.chartMode === 0 ? "渠道实时价格对比" : "单型号历史价格走势"}</h2>
            <small>${state.chartMode === 0 ? "本周已证实最新实售报价" : state.selectedModel}</small>
          </div>
          <div class="row wrap tight">
            ${
              state.chartMode === 0
                ? `<select class="select-inline" data-ov-brand aria-label="筛选品牌">
                    <option value="GE" ${state.chartGroup === "GE" ? "selected" : ""}>GE 品牌 (5款)</option>
                    <option value="Hotpoint" ${state.chartGroup === "Hotpoint" ? "selected" : ""}>Hotpoint 品牌 (5款)</option>
                  </select>`
                : `<select class="select-inline" data-ov-model aria-label="选择型号">
                    ${MODELS.map((m) => `<option value="${m}" ${state.selectedModel === m ? "selected" : ""}>${m}</option>`).join("")}
                  </select>`
            }
            <div class="segmented">
              <button class="${state.chartMode === 0 ? "on" : ""}" data-chart-mode="0">渠道对比</button>
              <button class="${state.chartMode === 1 ? "on" : ""}" data-chart-mode="1">价格趋势</button>
            </div>
          </div>
        </div>
        <div class="panel-body">
          ${buildPriceChartHTML({
            rows,
            week,
            mode: state.chartMode,
            group: state.chartGroup,
            selectedModel: state.selectedModel,
            mutedChannels: state.mutedChannels,
            msrpValue: selectedProd?.msrp ?? null,
            chartId: "ov-chart",
            height: 270,
          })}
        </div>
        <div class="panel-foot">
          <span>${icon("info", 14)} 建议零售价 (MSRP) 单列不参与实售比价；不同渠道邮编可能不同，点击柱体/圆点可核对来源页证据。</span>
          <button class="link-btn" data-go-tab="pricing">进入深度价格追踪 ${icon("chevRight", 14)}</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>本周重点变化</h2>
            <span class="badge brand">${found.length} 项信号</span>
          </div>
          <button class="link-btn" data-open-highlights>查看全部 ${icon("chevRight", 14)}</button>
        </div>
        <div class="panel-body">
          ${
            found.length
              ? `<div class="feed-list">
                  ${found
                    .slice(0, 4)
                    .map((f, idx) => {
                      const icoName = ["down", "tag", "store", "info"][f.kind] || "info";
                      return `
                        <button class="feed-item" data-finding-idx="${idx}">
                          <span class="feed-icon k${f.kind}">${icon(icoName, 18)}</span>
                          <div class="feed-copy">
                            <strong>${esc(f.title)}</strong>
                            <p>${esc(f.body)}</p>
                          </div>
                          ${icon("chevRight", 16)}
                        </button>`;
                    })
                    .join("")}
                </div>`
              : `<div class="empty-state">${icon("inbox", 28)}<strong>本周暂无重点变化</strong></div>`
          }
        </div>
      </div>
    </section>

    <!-- Weekly Auto-Scrape WoW Diff Panel -->
    <section class="panel">
      <div class="wow-bar">
        <button class="wow-lead" data-toggle-wow>
          <span class="feed-icon k0">${icon("clock", 18)}</span>
          <div>
            <strong>与上周自动采价对比（40 组监控矩阵）</strong>
            <small>${
              diff.counts.pairs
                ? `${diff.counts.up} 涨 · ${diff.counts.down} 跌 · ${diff.counts.flat} 持平 · ${diff.counts.regionConfirmed}/${diff.counts.pairs} 同邮编确认`
                : diff.summary
            }</small>
          </div>
        </button>
        <div class="wow-pills">
          <button class="wow-pill" data-wow-quick="全部"><b>${diff.counts.verified}</b> 已核实实售</button>
          <button class="wow-pill" data-wow-quick="建议价"><b>${diff.counts.msrp}</b> 官网建议价</button>
          <button class="wow-pill ${diff.counts.pending ? "warn" : ""}" data-wow-quick="待核实"><b>${diff.counts.pending}</b> 待核实</button>
        </div>
        <div class="row tight">
          <span class="text-sm text-muted">${icon("refresh", 13)} ${batchTime ? `${batchTime} CST 已采集` : "每周一 09:00 CST 自动采集"}</span>
          <button class="btn sm" data-toggle-wow>
            ${state.wowExpanded ? "收起明细" : "展开对比"}
            ${icon(state.wowExpanded ? "chevUp" : "chevDown", 14)}
          </button>
        </div>
      </div>

      ${
        state.wowExpanded
          ? `
        <div class="wow-body">
          <div class="wow-toolbar">
            <div class="segmented">
              ${["全部", "价格变化", "促销信息", "待核实", "建议价"]
                .map((opt) => `<button class="${wowFilter === opt ? "on" : ""}" data-wow-filter="${opt}">${opt}</button>`)
                .join("")}
            </div>
            <div class="row tight wrap">
              <select class="select-inline" data-wow-model aria-label="筛选型号">
                <option value="">全部型号</option>
                ${MODELS.map((m) => `<option value="${m}" ${wowModel === m ? "selected" : ""}>${m}</option>`).join("")}
              </select>
              <select class="select-inline" data-wow-channel aria-label="筛选渠道">
                <option value="">全部渠道</option>
                ${MARKET_CHANNELS.map((c) => `<option value="${c}" ${wowChannel === c ? "selected" : ""}>${c}</option>`).join("")}
              </select>
            </div>
          </div>
          ${
            wowRows.length
              ? `<div class="table-scroll">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>型号</th>
                        <th>渠道</th>
                        <th>上周 (${shortDay(day(week, -7))})</th>
                        <th>本周 (${shortDay(week)})</th>
                        <th>周环比变化</th>
                        <th>比较口径</th>
                        <th>促销变化 / 核实说明</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${wowRows
                        .map((v) => {
                          const { r, prior, kind, previous, current, delta, change } = v;
                          const deltaHTML =
                            delta != null
                              ? `<span class="${delta > 0 ? "delta-up" : delta < 0 ? "delta-down" : "delta-flat"}">${moneyChange(delta)}${
                                  change ? ` <small>(${change > 0 ? "+" : ""}${change.toFixed(1)}%)</small>` : ""
                                }</span>`
                              : v.msrpDelta != null
                                ? `<small>建议价 ${moneyChange(v.msrpDelta)}</small>`
                                : "—";
                          return `
                            <tr>
                              <td><strong>${esc(r.model)}</strong></td>
                              <td>${renderChannelBadge(r.channel, false)}</td>
                              <td>${
                                prior
                                  ? `<button class="link-btn" data-detail-id="${esc(prior.id)}">${
                                      previous != null ? usd(previous) : verified(prior) && prior.msrp ? "MSRP " + usd(prior.msrp) : prior.status
                                    }</button>`
                                  : "—"
                              }</td>
                              <td><button class="link-btn" data-detail-id="${esc(r.id)}"><b>${
                                current != null ? usd(current) : verified(r) && r.msrp ? "MSRP " + usd(r.msrp) : "—"
                              }</b></button></td>
                              <td>${deltaHTML}</td>
                              <td>
                                <span class="badge ${!verified(r) || kind === "地区待核" ? "wait" : v.sameArea ? "good" : "neutral"}">${esc(kind)}</span>
                                ${v.sameArea && r.location ? `<small class="text-muted"> ${esc(r.location)}</small>` : ""}
                              </td>
                              <td style="max-width:340px;font-size:12.5px;color:var(--ink-secondary)">${
                                !verified(r) ? esc(r.source) : esc(v.promo) + (r.promotion ? `<br><small>${esc(r.promotion)}</small>` : "")
                              }</td>
                              <td><button class="btn sm ghost" data-detail-id="${esc(r.id)}">查看依据</button></td>
                            </tr>`;
                        })
                        .join("")}
                    </tbody>
                  </table>
                </div>`
              : `<div class="empty-state"><strong>当前筛选条件下无匹配记录</strong></div>`
          }
          <div class="panel-foot">
            <span>${icon("info", 14)} ${esc(diff.summary)}</span>
            <small>上周 ${shortDay(day(week, -7))}–${shortDay(day(week, -1))} vs 本周 ${shortDay(week)}–${shortDay(day(week, 6))}</small>
          </div>
        </div>`
          : ""
      }
    </section>

    <!-- Full 10-Model Channel Price Matrix -->
    <section class="panel" id="price-matrix-section">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>10 款核心型号全渠道报价矩阵</h2>
          <small>单位：美元 / 台 · 绿色高亮为同款零售最低价</small>
        </div>
        <div class="row wrap tight">
          <label class="search-box">
            ${icon("search", 15)}
            <input type="text" placeholder="搜索型号…" value="${esc(mf.query)}" data-matrix-q />
          </label>
          <select class="select-inline" data-matrix-brand aria-label="筛选品牌">
            <option value="">全部品牌</option>
            <option value="GE" ${mf.brand === "GE" ? "selected" : ""}>GE</option>
            <option value="Hotpoint" ${mf.brand === "Hotpoint" ? "selected" : ""}>Hotpoint</option>
          </select>
          <select class="select-inline" data-matrix-channel aria-label="筛选渠道">
            <option value="">全部渠道</option>
            ${CHANNELS.map((c) => `<option value="${c}" ${mf.channel === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
          <button class="btn sm ${mf.onlySale ? "active-filter" : ""}" data-matrix-sale>
            ${icon("sliders", 14)} 仅看促销
          </button>
        </div>
      </div>

      ${
        matrixModels.length
          ? `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>监测型号与容积</th>
                    ${matrixChannels.map((c) => `<th>${renderChannelBadge(c, true)}</th>`).join("")}
                    <th>零售价差</th>
                    <th>趋势</th>
                  </tr>
                </thead>
                <tbody>
                  ${matrixModels
                    .map((m) => {
                      const retailQuotes = quotes.filter((r) => r.model === m && matrixChannels.includes(r.channel) && r.channel !== "GE 官网");
                      const retailPrices = retailQuotes.map((r) => priceOf(r)).filter((x) => x != null);
                      const minRetail = retailPrices.length ? Math.min(...retailPrices) : null;
                      const spread = retailPrices.length >= 2 ? Math.max(...retailPrices) - minRetail : null;

                      return `
                        <tr>
                          <td>
                            <button data-goto-model-trend="${m}" title="查看 ${m} 历史趋势">
                              ${renderModelCell(m)}
                            </button>
                          </td>
                          ${matrixChannels
                            .map((c) => {
                              const q = quotes.find((r) => samePair(r, m, c));
                              const fallback =
                                q ||
                                sorted(
                                  wkRows.filter(
                                    (r) => samePair(r, m, c) && (r.msrp || priceOf(r) != null || r.type === "价格监测" || r.type === "渠道策略")
                                  )
                                )[0];
                              if (!fallback) return `<td class="text-muted">—</td>`;
                              const isBest = q && c !== "GE 官网" && minRetail != null && retailPrices.length >= 2 && priceOf(q) === minRetail;
                              const discount = pctOf(fallback);
                              const isEdited = store.isPersonalEdit(fallback.id);

                              if (q) {
                                return `
                                  <td>
                                    <button class="price-btn ${isBest ? "best-price" : ""}" data-detail-id="${esc(q.id)}">
                                      <span class="p-main">
                                        ${usd(priceOf(q))}
                                        ${discount > 0 ? `<span class="disc-tag">-${discount.toFixed(0)}%</span>` : ""}
                                        ${isEdited ? `<span class="badge edit" style="padding:0 5px;font-size:10px">改</span>` : ""}
                                      </span>
                                      <span class="p-sub">
                                        ${discount > 0 ? `<del>${usd(q.original)}</del>` : q.current != null ? "标价" : ""}
                                        ${q.location ? `· ${esc(q.location)}` : ""}
                                      </span>
                                    </button>
                                  </td>`;
                              }
                              return `
                                <td>
                                  <button class="price-btn" data-detail-id="${esc(fallback.id)}">
                                    <span class="p-sub">
                                      ${
                                        fallback.msrp && verified(fallback)
                                          ? `<b>MSRP ${usd(fallback.msrp)}</b>`
                                          : renderStatusBadge(fallback.status)
                                      }
                                    </span>
                                  </button>
                                </td>`;
                            })
                            .join("")}
                          <td><b>${spread != null ? usd(spread) : "—"}</b></td>
                          <td>
                            <button class="btn icon-only ghost" data-goto-model-trend="${m}" title="查看走势">
                              ${icon("trend", 16)}
                            </button>
                          </td>
                        </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state"><strong>没有符合条件的型号</strong><button class="link-btn" data-matrix-reset>重置筛选</button></div>`
      }
      <div class="panel-foot">
        <span>横线表示本周未取得公开报价，不代表缺货。点击任意价格单元格查看抓取来源与个人编辑。</span>
        <button class="link-btn" data-go-records-week>查看本周全部记录 ${icon("chevRight", 14)}</button>
      </div>
    </section>

    <!-- Operational Advice -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>经营与库存影响判断</h2>
          <span class="badge guess">基于本周数据自动推演</span>
        </div>
        <button class="link-btn" data-go-tab="operations">进入经营分析与促销日历 ${icon("chevRight", 14)}</button>
      </div>
      <div class="panel-body">
        <div class="advice-grid">
          ${advice(rows, week)
            .map(
              (a) => `
            <div class="advice-card">
              <strong>${icon(a.icon, 16)} ${esc(a.title)}</strong>
              <p>${esc(a.text)}</p>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>
  `;
}
