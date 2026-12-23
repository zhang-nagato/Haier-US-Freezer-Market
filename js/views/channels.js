// Tab 4: Channel Intelligence — Retailer Profiles, Brand Assortment, & 40-Slot Live Monitor
import { icon, esc } from "../icons.js";
import { usd, qty, byWeek, quoteList, samePair, priceOf, verified } from "../analytics.js";
import { renderChannelBadge, renderStatusBadge } from "../charts.js";

export function renderChannels(state, store) {
  const chData = store.channels || { channels: [], benchmarkZip: "60601" };
  const wkRows = byWeek(store.rows, state.week);
  const wkQuotes = quoteList(wkRows);
  const filterCh = state.catalogChannel || "";

  const catalogItems = (store.catalog || []).filter((item) => !filterCh || item.channel === filterCh);

  return `
    <!-- Benchmark Strip -->
    <div class="alert-box info row between wrap">
      <span>${icon("store", 15)} <strong>基准采价邮编：</strong>${esc(chData.benchmarkZip)} · 覆盖 4 大主力平台 × 10 款核心型号 = 40 组每周一自动巡检清单</span>
      <span class="text-sm">数据更新时间：${esc((chData.updatedAt || "").slice(0, 10))}</span>
    </div>

    <!-- 4 Retailer Intelligence Cards -->
    <section class="channel-grid">
      ${(chData.channels || [])
        .map((ch) => {
          const liveQuotes = wkQuotes.filter((r) => r.channel === ch.name);
          const livePending = wkRows.filter((r) => r.channel === ch.name && !verified(r));
          const maxBrandCnt = Math.max(...(ch.topBrands || []).map((b) => b[1]), 1);

          return `
            <article class="channel-card">
              <div class="channel-banner">
                <div class="channel-banner-left">
                  <span class="channel-logo-lg"><img src="./${esc(ch.logo)}" alt="${esc(ch.name)}" /></span>
                  <div>
                    <h2 style="font-size:16px">${esc(ch.name)}</h2>
                    <small class="text-muted">${esc(ch.role)}</small>
                  </div>
                </div>
                <a class="btn sm" href="${esc(ch.website)}" target="_blank" rel="noopener noreferrer">
                  访问美站 ${icon("extLink", 13)}
                </a>
              </div>

              <div class="channel-kpis">
                <div class="channel-kpi-item">
                  <small>全品类审计 SKU</small>
                  <b>${qty(ch.auditedSkus)}</b>
                </div>
                <div class="channel-kpi-item">
                  <small>本周已证实报价</small>
                  <b style="color:var(--good-ink)">${liveQuotes.length} <small style="font-weight:500">/ ${ch.carriedModels.length}</small></b>
                </div>
                <div class="channel-kpi-item">
                  <small>价格带中位数</small>
                  <b>${usd(ch.medianPrice)}</b>
                </div>
              </div>

              <div class="panel-body col" style="gap:14px">
                <div>
                  <strong style="font-size:12.5px;display:block;margin-bottom:7px">渠道促销与核价机制</strong>
                  <ul class="bullet-list">
                    ${(ch.promoMechanics || []).map((m) => `<li>${esc(m)}</li>`).join("")}
                  </ul>
                </div>

                <div>
                  <strong style="font-size:12.5px;display:block;margin-bottom:7px">渠道冷柜品牌结构（核价样本分布）</strong>
                  <div class="col" style="gap:6px">
                    ${(ch.topBrands || [])
                      .slice(0, 5)
                      .map(([brand, cnt]) => {
                        const pct = Math.round((cnt / maxBrandCnt) * 100);
                        return `
                          <div class="row tight text-sm">
                            <span style="width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(brand)}</span>
                            <div class="bar-track" style="flex:1"><div class="bar-fill" style="width:${pct}%;background:${ch.color}"></div></div>
                            <span style="width:42px;text-align:right;font-weight:650">${cnt}</span>
                          </div>`;
                      })
                      .join("")}
                  </div>
                </div>

                <div class="info-block">
                  <strong>核心盯盘要点</strong>
                  <p>${esc(ch.watchPoints)}</p>
                </div>

                ${
                  ch.recentSignals?.length
                    ? `<div class="col" style="gap:4px">
                        <strong style="font-size:12px;color:var(--ink-muted)">近期渠道动态</strong>
                        ${ch.recentSignals.map((s) => `<div class="text-sm">· ${esc(s)}</div>`).join("")}
                      </div>`
                    : ""
                }
              </div>
              <div class="panel-foot">
                <span>家用 ${qty(ch.residentialSkus)} · 商用 ${qty(ch.commercialSkus)} · 区间 ${usd(ch.priceRange?.[0])}–${usd(ch.priceRange?.[1])}</span>
                <span>本周待核实 ${livePending.length} 项</span>
              </div>
            </article>`;
        })
        .join("")}
    </section>

    <!-- 40-Slot Automated Monitoring Catalog -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>每周一自动抓取监测清单（40 组渠道直达链接）</h2>
          <span class="badge brand">${catalogItems.length} 项</span>
        </div>
        <select class="select-inline" data-catalog-channel aria-label="筛选渠道">
          <option value="">全部 4 个渠道 (40 组)</option>
          ${(chData.channels || []).map((c) => `<option value="${esc(c.name)}" ${filterCh === c.name ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
        </select>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>监测 Key</th>
              <th>型号</th>
              <th>渠道</th>
              <th>本周最新采集结果</th>
              <th>状态</th>
              <th>官方监控 URL</th>
            </tr>
          </thead>
          <tbody>
            ${catalogItems
              .map((item) => {
                const match =
                  wkQuotes.find((r) => samePair(r, item.model, item.channel)) ||
                  wkRows.find((r) => samePair(r, item.model, item.channel));
                const priceDisplay = match
                  ? priceOf(match) != null
                    ? `<b>${usd(priceOf(match))}</b>${match.original ? ` <del class="text-muted">${usd(match.original)}</del>` : ""}`
                    : match.msrp
                      ? `MSRP ${usd(match.msrp)}`
                      : "无公开实售"
                  : "本周未采集";
                return `
                  <tr>
                    <td class="mono text-sm text-muted">${esc(item.key)}</td>
                    <td><b>${esc(item.model)}</b></td>
                    <td>${renderChannelBadge(item.channel)}</td>
                    <td>${match ? `<button class="link-btn" style="color:var(--ink-primary)" data-detail-id="${esc(match.id)}">${priceDisplay}</button>` : `<span class="text-muted">${priceDisplay}</span>`}</td>
                    <td>${match ? renderStatusBadge(match.status) : `<span class="badge neutral">待采集</span>`}</td>
                    <td>
                      <a class="link-btn text-sm" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">
                        打开商品页 ${icon("extLink", 13)}
                      </a>
                    </td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}
