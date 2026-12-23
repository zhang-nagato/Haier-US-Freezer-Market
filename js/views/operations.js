// Tab 6: Promotion Calendar & Operations Analysis
import { icon, esc } from "../icons.js";
import {
  MODELS,
  CHANNELS,
  STATES,
  byWeek,
  day,
  monday,
  shortDay,
  monthDay,
  today,
  verified,
  priceOf,
  usd,
  qty,
  isOffer,
  sorted,
  advice,
} from "../analytics.js";
import { buildOrderSeasonalityChartHTML, renderChannelBadge, renderStatusBadge } from "../charts.js";

const mPrefix = (s) => s.slice(0, 7);
function shiftMonth(ym, diff) {
  const dt = new Date(ym + "-01T00:00:00Z");
  dt.setUTCMonth(dt.getUTCMonth() + diff);
  return dt.toISOString().slice(0, 7);
}
function dayActivity(r, d) {
  if (r.start === d && r.end === d) return "当日";
  if (r.end === d) return "截止";
  if (r.start === d) return "开始";
  if (r.start && r.end && r.start < d && r.end > d) return "进行中";
  if (r.date === d) return "采价";
  return "";
}

export function renderOperations(state, store) {
  const rows = store.rows;
  const week = state.week;
  const sub = state.opsSub || "calendar";

  return `
    <div class="row between wrap">
      <div class="segmented">
        <button class="${sub === "calendar" ? "on" : ""}" data-ops-sub="calendar">${icon("calendar", 14)} 促销档期日历</button>
        <button class="${sub === "analysis" ? "on" : ""}" data-ops-sub="analysis">${icon("warehouse", 14)} 销量、库存与月度订单</button>
      </div>
      <div class="row tight">
        <button class="btn sm primary" data-add-preset="${sub === "calendar" ? "promo" : "sales"}">
          ${icon("plus", 14)} ${sub === "calendar" ? "新增促销档期" : "补充周销量与库存"}
        </button>
      </div>
    </div>

    ${sub === "calendar" ? renderPromoCalendar(state, rows, week) : renderOpsAnalysis(state, rows, week)}
  `;
}

function renderPromoCalendar(state, rows, week) {
  const ym = state.calMonth || mPrefix(day(week, 3));
  const selectedDay = state.calDay || "";
  const cf = state.calFilter;

  const offers = rows.filter(
    (r) =>
      isOffer(r) &&
      (!cf.model || r.model === cf.model) &&
      (!cf.channel || r.channel === cf.channel) &&
      (!cf.status || r.status === cf.status)
  );

  const firstDay = ym + "-01";
  const nextMonthFirst = shiftMonth(ym, 1) + "-01";
  const monthEnd = day(nextMonthFirst, -1);
  const gridStart = monday(firstDay);
  const totalCells = Math.ceil((Date.parse(nextMonthFirst) - Date.parse(gridStart)) / 604800000) * 7;

  const monthEvents = sorted(
    offers.filter(
      (r) =>
        [r.date, r.start, r.end].some((d) => d?.startsWith(ym)) ||
        (r.start && r.end && r.start < firstDay && r.end > monthEnd)
    )
  );
  const sideList = (selectedDay ? offers.filter((r) => dayActivity(r, selectedDay)) : monthEvents).sort(
    (a, b) => Number(!a.end) - Number(!b.end) || (a.end || a.start || a.date).localeCompare(b.end || b.start || b.date)
  );

  return `
    <div class="row wrap tight">
      <select class="select-inline" data-cal-model aria-label="筛选型号">
        <option value="">全部型号</option>
        ${MODELS.map((m) => `<option value="${m}" ${cf.model === m ? "selected" : ""}>${m}</option>`).join("")}
      </select>
      <select class="select-inline" data-cal-channel aria-label="筛选渠道">
        <option value="">全部渠道</option>
        ${CHANNELS.map((c) => `<option value="${c}" ${cf.channel === c ? "selected" : ""}>${c}</option>`).join("")}
      </select>
      <select class="select-inline" data-cal-status aria-label="筛选状态">
        <option value="">全部状态</option>
        ${STATES.map((s) => `<option value="${s}" ${cf.status === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
    </div>

    <div class="calendar-layout">
      <section class="panel">
        <div class="panel-head">
          <div class="row tight">
            <button class="btn icon-only sm" data-cal-shift="-1" aria-label="上个月">${icon("chevLeft", 15)}</button>
            <h2 style="min-width:110px;text-align:center">${ym.slice(0, 4)} 年 ${+ym.slice(5)} 月</h2>
            <button class="btn icon-only sm" data-cal-shift="1" aria-label="下个月">${icon("chevRight", 15)}</button>
          </div>
          <div class="row tight text-sm">
            <span class="cal-tag due">截止</span>
            <span class="cal-tag">活动进行</span>
            <span class="cal-tag obs">采价快照</span>
          </div>
        </div>
        <div class="panel-body">
          <div class="cal-grid">
            ${"一二三四五六日"
              .split("")
              .map((w) => `<div class="cal-weekday">周${w}</div>`)
              .join("")}
            ${Array.from({ length: totalCells }, (_, idx) => {
              const d = day(gridStart, idx);
              const on = offers.filter((r) => dayActivity(r, d));
              const due = on.filter((r) => dayActivity(r, d) === "截止").length;
              const act = on.filter((r) => !["采价", "截止"].includes(dayActivity(r, d))).length;
              const obs = on.length - due - act;
              const cls = [
                "cal-day",
                mPrefix(d) !== ym ? "other" : "",
                d >= week && d <= day(week, 6) ? "in-week" : "",
                d === selectedDay ? "selected" : "",
                d === today() ? "today" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return `
                <button class="${cls}" data-cal-day="${d}">
                  <b>${Number(d.slice(8))}</b>
                  ${due ? `<span class="cal-tag due">${due} 截止</span>` : ""}
                  ${act ? `<span class="cal-tag">${act} 活动</span>` : ""}
                  ${obs ? `<span class="cal-tag obs">${obs} 采价</span>` : ""}
                </button>`;
            }).join("")}
          </div>
        </div>
        <div class="panel-foot">
          <span>${icon("info", 14)} 仅标注页面明确披露的起止日期；仅有采价日的促销记录不臆测结束日。</span>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>${selectedDay ? monthDay(selectedDay) + " 促销明细" : "本月促销记录"}</h2>
            <span class="badge brand">${sideList.length}</span>
          </div>
          ${selectedDay ? `<button class="link-btn" data-cal-day="">查看整月</button>` : ""}
        </div>
        <div class="panel-body">
          ${
            sideList.length
              ? `<div class="feed-list" style="max-height:510px;overflow-y:auto">
                  ${sideList
                    .map(
                      (r) => `
                    <button class="feed-item" data-detail-id="${esc(r.id)}">
                      <div class="feed-copy">
                        <div class="row between">
                          ${renderChannelBadge(r.channel)}
                          ${renderStatusBadge(r.status)}
                        </div>
                        <div class="row between" style="margin-top:5px">
                          <strong>${esc(r.model)} · ${esc(r.title)}</strong>
                          <b style="color:var(--brand)">${usd(priceOf(r))}</b>
                        </div>
                        <small class="text-muted">
                          ${r.start ? shortDay(r.start) + " 开始 · " : ""}${
                        r.end ? shortDay(r.end) + " 截止" : shortDay(r.date) + " 采价 · 档期待核"
                      }
                        </small>
                      </div>
                    </button>`
                    )
                    .join("")}
                </div>`
              : `<div class="empty-state">${icon("inbox", 28)}<strong>该范围内暂无促销记录</strong></div>`
          }
        </div>
      </section>
    </div>
  `;
}

function renderOpsAnalysis(state, rows, week) {
  const of = state.opsFilter;
  const scoped = rows.filter(
    (r) =>
      (!of.model || r.model === of.model || r.model === "全型号") &&
      (!of.channel || r.channel === of.channel || (r.channel === "未分渠道" && r.model === "全型号"))
  );
  const focus = byWeek(scoped, week);
  const salesRows = sorted(focus.filter((r) => r.units != null || r.stock != null || r.orders != null));
  const sigType = state.opsSignalTab || "渠道策略";
  const signals = sorted(focus.filter((r) => r.type === sigType));
  const impacts = sorted(focus.filter((r) => r.impact || r.action));

  return `
    <div class="row wrap tight">
      <select class="select-inline" data-ops-model aria-label="经营分析型号">
        <option value="">全部型号</option>
        ${MODELS.map((m) => `<option value="${m}" ${of.model === m ? "selected" : ""}>${m}</option>`).join("")}
      </select>
      <select class="select-inline" data-ops-channel aria-label="经营分析渠道">
        <option value="">全部渠道</option>
        ${CHANNELS.map((c) => `<option value="${c}" ${of.channel === c ? "selected" : ""}>${c}</option>`).join("")}
      </select>
    </div>

    <!-- Advice Cards -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>本周经营推演建议</h2>
          <span class="badge guess">推测</span>
        </div>
      </div>
      <div class="panel-body">
        <div class="advice-grid">
          ${advice(scoped, week)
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

    <section class="grid-2-1">
      <div class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>月度订单季节性曲线（2025 vs 2026）</h2>
            <small>点击圆点查看当月分型号订单明细</small>
          </div>
        </div>
        <div class="panel-body">
          ${buildOrderSeasonalityChartHTML(rows, of.model, week)}
        </div>
        <div class="panel-foot">
          <span>2025/2026 年 10 月原表合计差异已按十款明细重算汇总；月度订单不直接等同终端周销量。</span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div class="panel-head-title">
            <h2>本周市场信号</h2>
          </div>
          <div class="segmented">
            ${["渠道策略", "季节性需求"]
              .map((t) => `<button class="${sigType === t ? "on" : ""}" data-ops-sig="${t}">${t}</button>`)
              .join("")}
          </div>
        </div>
        <div class="panel-body">
          ${
            signals.length
              ? `<div class="feed-list">
                  ${signals
                    .map(
                      (r) => `
                    <button class="feed-item" data-detail-id="${esc(r.id)}">
                      <div class="feed-copy">
                        <div class="row between">
                          <small class="text-muted">${esc(r.channel)} · ${shortDay(r.date)}</small>
                          ${renderStatusBadge(r.status)}
                        </div>
                        <strong style="margin-top:4px">${esc(r.title)}</strong>
                        ${r.action ? `<p>${esc(r.action)}</p>` : ""}
                      </div>
                    </button>`
                    )
                    .join("")}
                </div>`
              : `<div class="empty-state"><strong>本周暂无${esc(sigType)}记录</strong></div>`
          }
        </div>
      </div>
    </section>

    <!-- Terminal Sales & Stock Coverage -->
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>终端周销量与期末可售库存（WOS 估算）</h2>
        </div>
        <button class="btn sm" data-add-preset="sales">${icon("plus", 14)} 新增销量/库存记录</button>
      </div>
      ${
        salesRows.length
          ? `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>型号与渠道</th>
                    <th>周销量</th>
                    <th>期末库存</th>
                    <th>可售周数 (WOS)</th>
                    <th>订单量</th>
                    <th>截至日期</th>
                    <th>状态</th>
                    <th>依据</th>
                  </tr>
                </thead>
                <tbody>
                  ${salesRows
                    .map(
                      (r) => `
                    <tr>
                      <td><b>${esc(r.model)}</b><br><small class="text-muted">${esc(r.channel)} ${esc(r.location || "")}</small></td>
                      <td>${qty(r.units)}</td>
                      <td>${qty(r.stock)}</td>
                      <td><b>${verified(r) && r.units > 0 && r.stock != null ? (r.stock / r.units).toFixed(1) + " 周" : "—"}</b></td>
                      <td>${qty(r.orders)}</td>
                      <td class="mono">${esc(r.date)}</td>
                      <td>${renderStatusBadge(r.status)}</td>
                      <td><button class="link-btn" data-detail-id="${esc(r.id)}">详情</button></td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state">${icon("inbox", 28)}<strong>本周尚未录入终端周销量与期末库存</strong><small>点击右上角“补充周销量与库存”或上传 Excel 自动合并</small></div>`
      }
    </section>

    ${
      impacts.length
        ? `<section class="panel">
            <div class="panel-head">
              <div class="panel-head-title">
                <h2>本周判断与跟进行动</h2>
                <span class="badge neutral">${impacts.length} 条</span>
              </div>
            </div>
            <div class="panel-body">
              <div class="feed-list">
                ${impacts
                  .map(
                    (r) => `
                  <button class="feed-item" data-detail-id="${esc(r.id)}">
                    <div class="feed-copy">
                      <strong>${esc(r.title)} <small class="text-muted">· ${esc(r.channel)} · ${esc(r.model)}</small></strong>
                      <p>${esc([r.impact, r.action].filter(Boolean).join(" "))}</p>
                    </div>
                    ${icon("chevRight", 16)}
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
          </section>`
        : ""
    }
  `;
}
