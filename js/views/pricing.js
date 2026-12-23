// Tab 2: Deep Price Intelligence & Historical Trends
import { icon, esc } from "../icons.js";
import {
  MODELS,
  CHANNELS,
  priceOf,
  pctOf,
  usd,
  day,
  sorted,
} from "../analytics.js";
import {
  buildPriceChartHTML,
  buildDumbbellChartHTML,
  renderChannelBadge,
  renderStatusBadge,
} from "../charts.js";

export function renderPricing(state, store) {
  const rows = store.rows;
  const week = state.week;
  const selected = state.selectedModel;
  const prod = store.products?.models?.find((p) => p.model === selected);
  const channelFilter = state.trendChannel || "";
  const range = state.trendRange || "全部历史";

  const history = sorted(
    rows.filter(
      (r) =>
        r.model === selected &&
        (priceOf(r) != null || r.msrp != null || r.type === "价格监测") &&
        (!channelFilter || r.channel === channelFilter) &&
        r.date <= day(week, 6)
    )
  );

  return `
    <!-- Model Quick Selector Strip -->
    <div class="panel">
      <div class="panel-body" style="padding:14px 18px">
        <div class="row wrap between">
          <div class="row wrap tight">
            ${MODELS.map(
              (m) => `
              <button class="btn sm ${m === selected ? "primary" : ""}" data-select-model="${m}">
                ${m}
              </button>`
            ).join("")}
          </div>
          <div class="row tight">
            <select class="select-inline" data-trend-channel aria-label="渠道筛选">
              <option value="">全部渠道</option>
              ${CHANNELS.map((c) => `<option value="${c}" ${channelFilter === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
            <select class="select-inline" data-trend-range aria-label="时间范围">
              ${["近 4 周", "近 12 周", "近 26 周", "全部历史"]
                .map((r) => `<option value="${r}" ${range === r ? "selected" : ""}>${r}</option>`)
                .join("")}
            </select>
          </div>
        </div>
      </div>
    </div>

    <!-- Full-Width Historical Price Trend Chart -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>${esc(selected)} 多渠道历史价格趋势</h2>
          ${prod ? `<span class="badge brand">${esc(prod.brand)} · ${prod.capacityCuFt} ft³ · MSRP ${usd(prod.msrp)}</span>` : ""}
        </div>
        <label class="row tight text-sm" style="cursor:pointer">
          <input type="checkbox" ${state.includePending ? "checked" : ""} data-trend-pending />
          包含未核实的历史采价（空心点 / 虚线）
        </label>
      </div>
      <div class="panel-body">
        ${buildPriceChartHTML({
          rows,
          week,
          mode: 1,
          selectedModel: selected,
          channelFilter,
          range,
          includePending: state.includePending,
          mutedChannels: state.mutedChannels,
          msrpValue: prod?.msrp ?? null,
          chartId: "deep-trend-chart",
          height: 310,
        })}
      </div>
      <div class="panel-foot">
        <span>${icon("info", 14)} 实线表示相邻周次已证实报价；虚线表示跨周缺测或包含待核实采价；悬停可对比当日多渠道价格。</span>
        <button class="btn sm primary" data-add-for-model="${esc(selected)}">${icon("plus", 14)} 补录该型号报价</button>
      </div>
    </section>

    <!-- All-Model Retail Spread vs MSRP Dumbbell Chart -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>全系 10 款零售价区间 vs 厂商建议零售价 (MSRP)</h2>
          <small>一目了然识别高折让机型与跨渠道价差</small>
        </div>
      </div>
      <div class="panel-body">
        ${buildDumbbellChartHTML(rows, store.products, week)}
      </div>
    </section>

    <!-- Filtered Price History Table -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>${esc(selected)} 历史采价明细</h2>
          <span class="badge neutral">${history.length} 条</span>
        </div>
      </div>
      ${
        history.length
          ? `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>截至日期</th>
                    <th>渠道</th>
                    <th>摘要</th>
                    <th>原价</th>
                    <th>实售价 / MSRP</th>
                    <th>折扣</th>
                    <th>邮编 / 地区</th>
                    <th>状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${history
                    .slice(0, 40)
                    .map((r) => {
                      const p = priceOf(r);
                      const d = pctOf(r);
                      return `
                        <tr>
                          <td class="mono">${esc(r.date)}</td>
                          <td>${renderChannelBadge(r.channel)}</td>
                          <td><button class="link-btn" style="color:var(--ink-primary);text-align:left" data-detail-id="${esc(r.id)}">${esc(r.title)}</button></td>
                          <td>${usd(r.original)}</td>
                          <td><b>${p != null ? usd(p) : r.msrp ? "MSRP " + usd(r.msrp) : "—"}</b></td>
                          <td>${d > 0 ? `<span class="disc-tag">-${d.toFixed(1)}%</span>` : "—"}</td>
                          <td class="text-muted">${esc(r.location || "—")}</td>
                          <td>${renderStatusBadge(r.status)}</td>
                          <td>
                            <div class="row tight">
                              <button class="btn icon-only ghost" data-detail-id="${esc(r.id)}" title="查看详情">${icon("book", 15)}</button>
                              <button class="btn icon-only ghost" data-edit-id="${esc(r.id)}" title="编辑">${icon("edit", 15)}</button>
                              <button class="btn icon-only ghost" data-copy-id="${esc(r.id)}" title="复用为本周">${icon("copy", 15)}</button>
                            </div>
                          </td>
                        </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state"><strong>该型号暂无匹配的历史采价记录</strong></div>`
      }
    </section>
  `;
}
