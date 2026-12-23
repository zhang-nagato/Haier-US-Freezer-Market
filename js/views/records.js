// Tab 7: Full Data Workbench & Personal Edit Ledger
import { icon, esc } from "../icons.js";
import {
  MODEL_LIST,
  CHANNEL_LIST,
  TYPES,
  STATES,
  filterRows,
  sorted,
  priceOf,
  usd,
  qty,
} from "../analytics.js";
import { renderChannelBadge, renderStatusBadge } from "../charts.js";

export function renderRecords(state, store) {
  const f = state.recFilter;
  const matched = sorted(filterRows(store.rows, f)).sort((a, b) => Number(!!a.month) - Number(!!b.month));
  const perPage = 16;
  const maxPage = Math.max(0, Math.ceil(matched.length / perPage) - 1);
  const page = Math.min(state.recPage || 0, maxPage);
  const slice = matched.slice(page * perPage, page * perPage + perPage);

  return `
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>全量监测记录库</h2>
          <span class="badge brand">匹配 ${matched.length} / 总计 ${store.rows.length} 条</span>
        </div>
        <div class="row tight wrap">
          <button class="btn sm ghost" data-rec-reset>${icon("refresh", 14)} 重置筛选</button>
          <button class="btn sm" data-export-filtered="xlsx" ${!matched.length ? "disabled" : ""}>${icon("spreadsheet", 14)} 导出筛选 Excel</button>
          <button class="btn sm" data-export-filtered="csv" ${!matched.length ? "disabled" : ""}>${icon("download", 14)} 导出 CSV</button>
        </div>
      </div>

      <!-- Filter Bar -->
      <div class="panel-body" style="padding:14px 20px;background:var(--bg-surface-2);border-bottom:1px solid var(--border-subtle)">
        <div class="row wrap tight">
          <label class="search-box" style="flex:1;min-width:210px">
            ${icon("search", 15)}
            <input type="text" style="width:100%" placeholder="搜索型号、摘要、来源、邮编、ID…" value="${esc(f.query)}" data-rec-f="query" />
          </label>
          <select class="select-inline" data-rec-f="model" aria-label="型号">
            <option value="">全部型号</option>
            ${MODEL_LIST.map((m) => `<option value="${m}" ${f.model === m ? "selected" : ""}>${m}</option>`).join("")}
          </select>
          <select class="select-inline" data-rec-f="channel" aria-label="渠道">
            <option value="">全部渠道</option>
            ${CHANNEL_LIST.map((c) => `<option value="${c}" ${f.channel === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
          <select class="select-inline" data-rec-f="type" aria-label="类型">
            <option value="">全部类型</option>
            ${TYPES.map((t) => `<option value="${t}" ${f.type === t ? "selected" : ""}>${t}</option>`).join("")}
          </select>
          <select class="select-inline" data-rec-f="status" aria-label="状态">
            <option value="">全部状态</option>
            ${STATES.map((s) => `<option value="${s}" ${f.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <input type="date" class="input" style="width:140px;height:34px" value="${esc(f.from)}" data-rec-f="from" aria-label="开始日期" />
          <span class="text-muted text-sm">至</span>
          <input type="date" class="input" style="width:140px;height:34px" value="${esc(f.to)}" data-rec-f="to" aria-label="结束日期" />
        </div>
      </div>

      ${
        slice.length
          ? `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>截至日期 / 邮编</th>
                    <th>型号 / 渠道</th>
                    <th>信息摘要与类别</th>
                    <th>原价</th>
                    <th>折扣价 / 标价</th>
                    <th>状态与来源</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${slice
                    .map((r) => {
                      const p = priceOf(r);
                      const isEdited = store.isPersonalEdit(r.id);
                      const isAuto = r.id.startsWith("market-");
                      return `
                        <tr>
                          <td>
                            <span class="mono">${esc(r.date)}</span>
                            ${r.location ? `<br><small class="text-muted">${esc(r.location)}</small>` : ""}
                          </td>
                          <td>
                            <b>${esc(r.model)}</b><br>
                            ${renderChannelBadge(r.channel)}
                          </td>
                          <td style="max-width:300px">
                            <button class="link-btn" style="color:var(--ink-primary);text-align:left" data-detail-id="${esc(r.id)}">${esc(r.title)}</button>
                            <div class="text-sm text-muted">
                              ${esc(r.type)}
                              ${r.month ? ` · ${esc(r.month)} (${qty(r.orders)} 台)` : ""}
                              ${r.units != null ? ` · 周销 ${qty(r.units)} 台` : ""}
                              ${r.stock != null ? ` · 库存 ${qty(r.stock)} 台` : ""}
                            </div>
                          </td>
                          <td>${usd(r.original)}</td>
                          <td>
                            <b>${usd(p)}</b>
                            ${r.msrp != null ? `<br><small class="text-muted">MSRP ${usd(r.msrp)}</small>` : ""}
                            ${r.current != null ? `<br><small class="text-muted">单机标价</small>` : ""}
                          </td>
                          <td>
                            <div class="row tight wrap">
                              ${renderStatusBadge(r.status)}
                              ${isEdited ? `<span class="badge edit">个人修改</span>` : isAuto ? `<span class="badge brand">自动采集</span>` : ""}
                            </div>
                          </td>
                          <td>
                            <div class="row tight">
                              <button class="btn icon-only ghost" data-detail-id="${esc(r.id)}" title="详情">${icon("book", 15)}</button>
                              <button class="btn icon-only ghost" data-edit-id="${esc(r.id)}" title="编辑">${icon("edit", 15)}</button>
                              <button class="btn icon-only ghost" data-copy-id="${esc(r.id)}" title="复用为本周">${icon("copy", 15)}</button>
                            </div>
                          </td>
                        </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>
            <div class="panel-foot">
              <span>显示第 ${page * perPage + 1} – ${Math.min(matched.length, (page + 1) * perPage)} 条，共 ${matched.length} 条</span>
              <div class="row tight">
                <button class="btn sm" data-rec-page="${page - 1}" ${page <= 0 ? "disabled" : ""}>${icon("chevLeft", 14)} 上一页</button>
                <span class="text-sm" style="padding:0 6px">${page + 1} / ${maxPage + 1}</span>
                <button class="btn sm" data-rec-page="${page + 1}" ${page >= maxPage ? "disabled" : ""}>下一页 ${icon("chevRight", 14)}</button>
              </div>
            </div>`
          : `<div class="empty-state">${icon("inbox", 32)}<strong>没有符合筛选条件的记录</strong><button class="link-btn" data-rec-reset>清除筛选</button></div>`
      }
    </section>
  `;
}
