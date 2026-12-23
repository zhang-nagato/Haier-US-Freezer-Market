// Tab 5: US Chest Freezer Market Intelligence & Auto-Updated Industry News
import { icon, esc } from "../icons.js";
import { buildOrderSeasonalityChartHTML } from "../charts.js";

export function renderMarket(state, store) {
  const mkt = store.market || { overview: {}, news: [] };
  const ov = mkt.overview || {};
  const newsCat = state.marketCategory || "全部";
  const allNews = mkt.news || [];
  const categories = ["全部", ...Array.from(new Set(allNews.map((n) => n.category).filter(Boolean)))];
  const visibleNews = allNews.filter((n) => newsCat === "全部" || n.category === newsCat);

  const impactColors = { 高: "danger", 中: "wait", 低: "neutral" };

  return `
    <!-- Top Market KPIs -->
    <section class="kpi-grid">
      ${(ov.keyMetrics || [])
        .map(
          (m, idx) => `
        <div class="kpi-card" style="--kpi-accent:${["#005aab", "#f96302", "#059669", "#7c3aed"][idx % 4]};cursor:default">
          <div class="kpi-top">
            <span>${esc(m.label)}</span>
            <span class="kpi-icon">${icon(["box", "store", "globe", "star"][idx % 4], 16)}</span>
          </div>
          <div class="kpi-value" style="font-size:24px">${esc(m.value)}</div>
          <div class="kpi-sub"><span>${esc(m.sub)}</span></div>
        </div>`
        )
        .join("")}
    </section>

    <!-- Live Weekly Auto-Fetched US Market News + Structural Trends -->
    <section class="grid-2-1">
      <div class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>美国冷柜市场情报与行业快讯</h2>
            <span class="badge good">${icon("refresh", 12)} 每周一 09:00 CST 自动抓取更新</span>
          </div>
          <div class="segmented">
            ${categories
              .slice(0, 6)
              .map((c) => `<button class="${newsCat === c ? "on" : ""}" data-mkt-cat="${esc(c)}">${esc(c)}</button>`)
              .join("")}
          </div>
        </div>
        <div class="panel-body">
          ${
            visibleNews.length
              ? `<div class="news-list">
                  ${visibleNews
                    .map(
                      (n) => `
                    <article class="news-card">
                      <div class="news-meta">
                        <span class="badge brand">${esc(n.category || "市场动态")}</span>
                        <span class="mono">${esc(n.date || "")}</span>
                        <span>· ${esc(n.source || "公开来源")}</span>
                        ${n.autoFetched ? `<span class="badge good">自动抓取</span>` : ""}
                      </div>
                      <h3>${esc(n.title)}</h3>
                      <p>${esc(n.summary)}</p>
                      ${
                        n.link
                          ? `<div><a class="link-btn text-sm" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">阅读原文来源 ${icon("extLink", 13)}</a></div>`
                          : ""
                      }
                    </article>`
                    )
                    .join("")}
                </div>`
              : `<div class="empty-state"><strong>该分类暂无快讯</strong></div>`
          }
        </div>
        <div class="panel-foot">
          <span>自动追踪关键词：US Chest Freezer Market · GE Appliances · Home Depot / Lowe's / Best Buy Freezers · ENERGY STAR / DOE</span>
          <span>更新日：${esc((mkt.updatedAt || "").slice(0, 10))}</span>
        </div>
      </div>

      <!-- Capacity Segments -->
      <div class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>美国卧式冷柜容积段结构</h2>
          </div>
        </div>
        <div class="panel-body col" style="gap:14px">
          ${(ov.capacitySegments || [])
            .map(
              (seg, idx) => `
            <div class="info-block" style="gap:7px">
              <div class="row between">
                <strong>${esc(seg.tier)}</strong>
                <span class="badge brand">估算份额 ~${seg.sharePct}%</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${seg.sharePct * 2.4}%;background:${["#64748b", "#005aab", "#059669", "#7c3aed"][idx % 4]}"></div>
              </div>
              <div class="text-sm"><b>主流价格带：</b>${esc(seg.typicalPrice)}</div>
              <p style="font-size:12.5px">${esc(seg.drivers)}</p>
              <small style="color:var(--brand);font-weight:600">我方布局：${esc(seg.ourPresence)}</small>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <!-- 6 Structural Market Trends -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>美国冷柜行业 6 大结构性趋势洞察</h2>
          <small>结合渠道核价、4,414 条用户原声与历史订单规律提炼</small>
        </div>
      </div>
      <div class="panel-body">
        <div class="grid-3">
          ${(ov.structuralTrends || [])
            .map(
              (t) => `
            <div class="advice-card">
              <div class="row between">
                <span class="badge brand">${esc(t.category)}</span>
                <span class="badge ${impactColors[t.impact] || "neutral"}">影响度：${esc(t.impact)}</span>
              </div>
              <strong style="margin-top:2px;font-size:14px">${esc(t.title)}</strong>
              <p>${esc(t.detail)}</p>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <!-- Seasonal Demand Pulse -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>美国市场季节性需求脉冲（2025 vs 2026 月度订单趋势）</h2>
          <small>反映 Q1 退税补货 · Q3 狩猎季前备货 · 10 月黑五压货周期</small>
        </div>
      </div>
      <div class="panel-body">
        ${buildOrderSeasonalityChartHTML(store.rows, "", state.week)}
      </div>
    </section>
  `;
}
