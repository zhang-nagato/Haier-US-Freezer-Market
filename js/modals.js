// Slide-over Evidence Drawer, Record Editor, Excel/File Smart Importer, Export & GitHub Sync Center, Command Search
import { icon, esc } from "./icons.js";
import {
  COLUMNS,
  NUM_COLS,
  MODEL_LIST,
  CHANNEL_LIST,
  TYPES,
  STATES,
  priceOf,
  pctOf,
  usd,
  qty,
  day,
  weekLabel,
  today,
  errorOf,
  byWeek,
} from "./analytics.js";
import { renderChannelBadge, renderModelCell, renderStatusBadge } from "./charts.js";
import {
  inspectUploadedFile,
  sheetGridToObjects,
  validateImportObjects,
} from "./xlsx-engine.js";
import {
  exportRecordsXlsx,
  exportTemplateXlsx,
  buildCSV,
  buildExecutiveReportHTML,
  triggerDownload,
} from "./exporter.js";

export function renderOverlay(state, store) {
  const ov = state.overlay;
  if (!ov) return "";

  if (ov.type === "detail") return renderDetailDrawer(ov.record, ov.returnModal, store);
  if (ov.type === "editor") return renderEditorModal(ov.mode, ov.record, ov.error || "");
  if (ov.type === "list") return renderListModal(ov.title, ov.note, ov.items);
  if (ov.type === "import") return renderImportModal(ov);
  if (ov.type === "export") return renderExportModal(state, store, ov);
  if (ov.type === "personal") return renderPersonalSyncModal(state, store, ov);
  if (ov.type === "productNote") return renderProductNoteModal(ov.model, store.getProductNote(ov.model));
  if (ov.type === "methodology") return renderMethodologyModal(store);
  if (ov.type === "cmdk") return renderCmdKModal(ov.query || "", store);
  return "";
}

function renderDetailDrawer(r, returnModal, store) {
  const isEdited = store.isPersonalEdit(r.id);
  const disc = pctOf(r);
  const metricKeys = ["original", "sale", "current", "msrp", "units", "stock", "orders"].filter((k) => r[k] != null);

  return `
    <div class="backdrop drawer-mode" data-close-backdrop>
      <div class="drawer-box" role="dialog" aria-label="记录详情">
        <div class="modal-head">
          <div class="row tight">
            ${returnModal ? `<button class="btn icon-only sm ghost" data-return-list>${icon("chevLeft", 16)}</button>` : ""}
            <h2>监测记录依据与详情</h2>
            ${isEdited ? `<span class="badge edit">个人修改</span>` : ""}
          </div>
          <button class="btn icon-only ghost" data-close-overlay aria-label="关闭">${icon("x", 18)}</button>
        </div>
        <div class="modal-body">
          <div class="row between">
            ${renderModelCell(r.model)}
            ${renderStatusBadge(r.status)}
          </div>
          <h3 style="font-size:17px;font-weight:750;line-height:1.4">${esc(r.title)}</h3>
          <div class="row wrap tight text-sm text-muted">
            ${renderChannelBadge(r.channel, true)}
            <span class="badge neutral">${esc(r.type)}</span>
            <span class="mono">截至 ${esc(r.date)}</span>
            ${r.location ? `<span class="badge brand">ZIP / 地区: ${esc(r.location)}</span>` : ""}
          </div>

          ${
            metricKeys.length || disc > 0
              ? `<div class="metric-strip">
                  ${metricKeys
                    .map(
                      (k) => `
                    <div class="metric-box">
                      <small>${COLUMNS[k]}</small>
                      <b>${["units", "stock", "orders"].includes(k) ? qty(r[k]) + " 台" : usd(r[k])}</b>
                    </div>`
                    )
                    .join("")}
                  ${
                    disc > 0
                      ? `<div class="metric-box"><small>单品降幅</small><b style="color:var(--danger-ink)">-${disc.toFixed(1)}%</b></div>`
                      : ""
                  }
                </div>`
              : ""
          }

          ${r.month ? `<div class="info-block"><strong>订单所属月份</strong><p class="mono">${esc(r.month)}</p></div>` : ""}
          ${r.promotion ? `<div class="info-block"><strong>促销活动说明</strong><p>${esc(r.promotion)}</p></div>` : ""}
          ${
            r.start || r.end
              ? `<div class="info-block"><strong>活动档期</strong><p>${esc(r.start || "开始日未披露")} 至 ${esc(r.end || "结束日未披露")}</p></div>`
              : ""
          }

          <div class="info-block">
            <div class="row between">
              <strong>数据来源与核实依据</strong>
              ${
                r.link
                  ? `<a class="link-btn text-sm" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${icon("extLink", 13)} 访问原网页</a>`
                  : ""
              }
            </div>
            <p>${esc(r.source)}</p>
            <small class="mono text-muted">Record ID: ${esc(r.id)}</small>
          </div>

          ${r.impact ? `<div class="info-block"><strong>影响判断（推测）</strong><p>${esc(r.impact)}</p></div>` : ""}
          ${r.action ? `<div class="info-block"><strong>建议跟进行动</strong><p>${esc(r.action)}</p></div>` : ""}

          ${
            r.model !== "全型号"
              ? `<button class="btn soft" data-goto-model-trend="${esc(r.model)}">${icon("trend", 15)} 查看 ${esc(r.model)} 多周价格走势</button>`
              : ""
          }
        </div>
        <div class="modal-foot" style="justify-content:space-between">
          <button class="btn sm ghost" style="color:var(--danger-ink)" data-delete-record="${esc(r.id)}">${icon("trash", 15)} 删除</button>
          <div class="row tight">
            <button class="btn" data-copy-id="${esc(r.id)}">${icon("copy", 15)} 复用为本周</button>
            <button class="btn primary" data-edit-id="${esc(r.id)}">${icon("edit", 15)} 个人编辑</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderEditorModal(mode, r, errorMsg) {
  const isOrder = r.type === "月度订单";
  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box wide" role="dialog" aria-label="${esc(mode)}记录">
        <div class="modal-head">
          <h2>${esc(mode)}监测记录</h2>
          <button class="btn icon-only ghost" data-close-overlay aria-label="关闭">${icon("x", 18)}</button>
        </div>
        <form id="record-editor-form" class="col" style="display:flex;flex-direction:column;flex:1;overflow:hidden;gap:0">
          <div class="modal-body">
            ${
              mode === "复用"
                ? `<div class="alert-box info">已保留历史记录作为参考模板。请更新日期、核实最新价格与来源后保存为新记录。</div>`
                : ""
            }
            <input type="hidden" name="id" value="${esc(r.id || "")}" />
            <div class="form-grid cols-3">
              <label class="field">型号
                <select class="select-el" name="model">
                  ${MODEL_LIST.map((m) => `<option value="${m}" ${r.model === m ? "selected" : ""}>${m}</option>`).join("")}
                </select>
              </label>
              <label class="field">渠道
                <select class="select-el" name="channel">
                  ${CHANNEL_LIST.map((c) => `<option value="${c}" ${r.channel === c ? "selected" : ""}>${c}</option>`).join("")}
                </select>
              </label>
              <label class="field">信息类型
                <select class="select-el" name="type">
                  ${TYPES.map((t) => `<option value="${t}" ${r.type === t ? "selected" : ""}>${t}</option>`).join("")}
                </select>
              </label>
              <label class="field">信息截至日期
                <input class="input" type="date" name="date" value="${esc(r.date || today())}" required />
              </label>
              <label class="field">核实状态
                <select class="select-el" name="status">
                  ${STATES.map((s) => `<option value="${s}" ${r.status === s ? "selected" : ""}>${s}</option>`).join("")}
                </select>
              </label>
              <label class="field">地区 / 邮编 (ZIP)
                <input class="input" type="text" name="location" placeholder="如 60601" value="${esc(r.location || "")}" />
              </label>
            </div>

            <label class="field">记录摘要
              <input class="input" type="text" name="title" placeholder="例如：FCM16SLWW 单品优惠价 $881" value="${esc(r.title || "")}" required />
            </label>

            <div class="form-divider">价格与促销（美元 / 台，未知留空）</div>
            <div class="form-grid cols-4">
              <label class="field">原价 (Original)
                <input class="input" type="number" step="0.01" min="0" name="original" placeholder="原价" value="${r.original ?? ""}" />
              </label>
              <label class="field">折扣价 (Sale)
                <input class="input" type="number" step="0.01" min="0" name="sale" placeholder="优惠后" value="${r.sale ?? ""}" />
              </label>
              <label class="field">单机标价 (Current)
                <input class="input" type="number" step="0.01" min="0" name="current" placeholder="无折扣时填" value="${r.current ?? ""}" />
              </label>
              <label class="field">建议零售价 (MSRP)
                <input class="input" type="number" step="0.01" min="0" name="msrp" placeholder="厂家建议价" value="${r.msrp ?? ""}" />
              </label>
            </div>
            <div class="form-grid cols-3">
              <label class="field" style="grid-column:span 1">优惠活动说明
                <input class="input" type="text" name="promotion" placeholder="活动名称、多件满减条件" value="${esc(r.promotion || "")}" />
              </label>
              <label class="field">活动开始日期
                <input class="input" type="date" name="start" value="${esc(r.start || "")}" />
              </label>
              <label class="field">活动结束日期
                <input class="input" type="date" name="end" value="${esc(r.end || "")}" />
              </label>
            </div>

            <div class="form-divider">终端销量、库存与月度订单（台）</div>
            <div class="form-grid cols-4">
              <label class="field">周销量
                <input class="input" type="number" step="1" min="0" name="units" value="${r.units ?? ""}" />
              </label>
              <label class="field">期末可售库存
                <input class="input" type="number" step="1" min="0" name="stock" value="${r.stock ?? ""}" />
              </label>
              <label class="field">订单台数
                <input class="input" type="number" step="1" min="0" name="orders" value="${r.orders ?? ""}" />
              </label>
              <label class="field">订单月份 (YYYY-MM)
                <input class="input" type="month" name="month" value="${esc(r.month || (isOrder ? today().slice(0, 7) : ""))}" />
              </label>
            </div>

            <div class="form-divider">来源与判断</div>
            <label class="field">来源链接 (URL)
              <input class="input" type="url" name="link" placeholder="https://..." value="${esc(r.link || "")}" />
            </label>
            <label class="field">来源说明（必填）
              <textarea class="textarea" rows="2" name="source" placeholder="记录网页依据、采价邮编条件或待核实原因" required>${esc(r.source || "")}</textarea>
            </label>
            <div class="form-grid cols-2">
              <label class="field">影响判断（推测）
                <input class="input" type="text" name="impact" value="${esc(r.impact || "")}" />
              </label>
              <label class="field">建议行动
                <input class="input" type="text" name="action" value="${esc(r.action || "")}" />
              </label>
            </div>

            ${errorMsg ? `<div class="alert-box error">${esc(errorMsg)}</div>` : ""}
          </div>
          <div class="modal-foot">
            <button class="btn" type="button" data-close-overlay>取消</button>
            <button class="btn primary" type="submit">${icon("save", 15)} 保存至个人工作台</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderListModal(title, note, items) {
  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box" role="dialog" aria-label="${esc(title)}">
        <div class="modal-head">
          <div class="row tight">
            <h2>${esc(title)}</h2>
            <span class="badge brand">${items.length} 条</span>
          </div>
          <button class="btn icon-only ghost" data-close-overlay aria-label="关闭">${icon("x", 18)}</button>
        </div>
        <div class="modal-body">
          ${note ? `<p class="text-sm text-muted">${esc(note)}</p>` : ""}
          ${
            items.length
              ? `<div class="feed-list">
                  ${items
                    .map(
                      (r) => `
                    <button class="feed-item" data-detail-from-list="${esc(r.id)}">
                      <div class="feed-copy">
                        <div class="row between">
                          <strong>${esc(r.title)}</strong>
                          ${priceOf(r) != null ? `<b style="color:var(--brand)">${usd(priceOf(r))}</b>` : ""}
                        </div>
                        <div class="row between" style="margin-top:4px">
                          <small class="text-muted">${esc(r.date)} · ${esc(r.channel)} · ${esc(r.model)}${r.location ? " · " + esc(r.location) : ""}</small>
                          ${renderStatusBadge(r.status)}
                        </div>
                      </div>
                    </button>`
                    )
                    .join("")}
                </div>`
              : `<div class="empty-state"><strong>暂无关联记录</strong></div>`
          }
        </div>
      </div>
    </div>
  `;
}

function renderImportModal(ov) {
  const preview = ov.preview;
  const replace = !!ov.replace;
  const toWrite = preview ? [...preview.fresh, ...(replace ? preview.changes : [])] : [];

  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box wide" role="dialog" aria-label="上传 Excel 与导入数据">
        <div class="modal-head">
          <div class="row tight">
            <h2>上传 Excel / 表格数据（个人修改与批量更新）</h2>
          </div>
          <button class="btn icon-only ghost" data-close-overlay aria-label="关闭">${icon("x", 18)}</button>
        </div>
        <div class="modal-body">
          <div class="dropzone" id="file-dropzone">
            ${icon("upload", 30)}
            <strong>${ov.fileName ? esc(ov.fileName) : "点击选择或直接拖拽 Excel / CSV / JSON / Markdown 文件到此"}</strong>
            <small>原生支持 <b>.xlsx</b>（含多工作表智能识别：标准模板、《工作台导入包》、《大冷柜产品》）、.csv、.tsv、.json、.md</small>
            <div class="row tight" style="margin-top:6px">
              <button type="button" class="btn sm primary" id="pick-upload-btn">${icon("spreadsheet", 14)} 选择本地文件</button>
              <button type="button" class="btn sm" data-dl-template="xlsx">${icon("download", 14)} 下载 Excel 模板 (.xlsx)</button>
              <button type="button" class="btn sm" data-dl-template="csv">${icon("download", 14)} 下载 CSV 模板</button>
            </div>
            <input type="file" id="hidden-file-input" hidden accept=".xlsx,.csv,.tsv,.json,.md" />
          </div>

          ${
            ov.sheets?.length > 1
              ? `<div class="row between wrap">
                  <span class="text-sm"><b>检测到 ${ov.sheets.length} 个 Excel 工作表</b>，请选择要导入的工作表：</span>
                  <select class="select-inline" data-import-sheet>
                    ${ov.sheets
                      .map(
                        (s) =>
                          `<option value="${esc(s.name)}" ${ov.activeSheet === s.name ? "selected" : ""}>${esc(s.name)} (${Math.max(0, s.rows.length - 1)} 行)</option>`
                      )
                      .join("")}
                  </select>
                </div>`
              : ""
          }

          ${ov.error ? `<div class="alert-box error">${esc(ov.error)}</div>` : ""}

          ${
            preview
              ? `
            <div class="metric-strip">
              <div class="metric-box"><small>识别总条数</small><b>${preview.total}</b></div>
              <div class="metric-box"><small>预计新增</small><b style="color:var(--good-ink)">${preview.fresh.length}</b></div>
              <div class="metric-box"><small>同 ID 变更</small><b style="color:var(--brand)">${preview.changes.length}</b></div>
              <div class="metric-box"><small>重复跳过</small><b>${preview.skipped}</b></div>
              <div class="metric-box"><small>校验错误</small><b style="color:${preview.errors.length ? "var(--danger-ink)" : "var(--ink-muted)"}">${preview.errors.length}</b></div>
            </div>

            ${
              preview.changes.length
                ? `<label class="row tight text-sm" style="cursor:pointer;font-weight:600">
                    <input type="checkbox" data-import-replace ${replace ? "checked" : ""} />
                    允许覆盖更新 ${preview.changes.length} 条同 ID 已有记录（保留个人修改标记）
                  </label>`
                : ""
            }

            ${
              preview.errors.length
                ? `<div class="alert-box error">
                    <b>发现 ${preview.errors.length} 条格式问题（以下为前 6 条）：</b><br>
                    ${preview.errors.slice(0, 6).map((e) => `· ${esc(e)}`).join("<br>")}
                  </div>`
                : ""
            }

            ${
              toWrite.length
                ? `<div class="table-scroll" style="max-height:220px;border:1px solid var(--border-subtle);border-radius:10px">
                    <table class="data-table">
                      <thead><tr><th>动作</th><th>日期</th><th>型号</th><th>渠道</th><th>价格 / 订单</th><th>状态</th></tr></thead>
                      <tbody>
                        ${toWrite
                          .slice(0, 12)
                          .map(
                            (r) => `
                          <tr>
                            <td><span class="badge ${preview.changes.includes(r) ? "brand" : "good"}">${preview.changes.includes(r) ? "更新" : "新增"}</span></td>
                            <td class="mono">${esc(r.date)}</td>
                            <td><b>${esc(r.model)}</b></td>
                            <td>${esc(r.channel)}</td>
                            <td>${priceOf(r) != null ? usd(priceOf(r)) : r.orders != null ? qty(r.orders) + " 台" : "—"}</td>
                            <td>${renderStatusBadge(r.status)}</td>
                          </tr>`
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>`
                : !preview.errors.length
                  ? `<div class="alert-box info">文件内所有记录已存在于当前数据集中，无需重复写入。</div>`
                  : ""
            }
          `
              : `
            <div class="info-block">
              <strong>使用方式与隐私保护</strong>
              <p>1. <b>本地即时个人修改</b>：上传的 Excel/CSV 仅保存在您当前浏览器的私有存储中，立即刷新所有图表与矩阵，且不会被每周一自动抓取覆盖。<br>
              2. <b>公开站自动同步（可选）</b>：您也可以在导出面板一键同步至 GitHub 仓库，或直接把修改后的 Excel 放入 GitHub 仓库的 <code>uploads/</code> 目录，GitHub Actions 会自动解析并重新发布网页。</p>
            </div>`
          }
        </div>
        <div class="modal-foot">
          <button class="btn" data-close-overlay>取消</button>
          <button class="btn primary" data-confirm-import ${!toWrite.length || preview?.errors?.length ? "disabled" : ""}>
            ${icon("check", 15)} 确认导入 ${toWrite.length ? toWrite.length + " 条记录" : ""}
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderExportModal(state, store) {
  const wkRows = byWeek(store.rows, state.week);
  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box" role="dialog" aria-label="导出周报与数据">
        <div class="modal-head">
          <h2>导出周报与多格式数据</h2>
          <button class="btn icon-only ghost" data-close-overlay aria-label="关闭">${icon("x", 18)}</button>
        </div>
        <div class="modal-body">
          <div class="text-sm text-muted">当前报告周：<b>${weekLabel(state.week)}</b> (${state.week} 至 ${day(state.week, 6)}) · 共 ${store.rows.length} 条记录</div>
          <div class="action-list">
            <button class="action-card" data-do-export="xlsx-all">
              <span class="feed-icon k2">${icon("spreadsheet", 20)}</span>
              <div class="action-card-body">
                <strong>完整 Excel 工作簿 (.xlsx) · 推荐</strong>
                <small>含「监测记录」「本周价格矩阵」「产品型谱与VOC」3 张工作表，修改后可直接再上传导入。</small>
              </div>
              ${icon("download", 16)}
            </button>
            <button class="action-card" data-do-export="html">
              <span class="feed-icon k0">${icon("fileText", 20)}</span>
              <div class="action-card-body">
                <strong>离线可打印管理层周报 (.html)</strong>
                <small>含重点变化、全渠道报价矩阵、环比对比、美国市场快讯与经营建议，适合邮件转发或打印 PDF。</small>
              </div>
              ${icon("download", 16)}
            </button>
            <button class="action-card" data-do-export="csv-week">
              <span class="feed-icon k1">${icon("table", 20)}</span>
              <div class="action-card-body">
                <strong>本周监测记录 (.csv)</strong>
                <small>导出本周 ${wkRows.length} 条 UTF-8 带 BOM CSV 记录，兼容 Excel / WPS / Numbers。</small>
              </div>
              ${icon("download", 16)}
            </button>
            <button class="action-card" data-do-export="json">
              <span class="feed-icon k3">${icon("database", 20)}</span>
              <div class="action-card-body">
                <strong>全量 JSON 备份 (.json)</strong>
                <small>完整保留全部 ${store.rows.length} 条记录及 ID，用于归档备份或跨设备迁移。</small>
              </div>
              ${icon("download", 16)}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderPersonalSyncModal(state, store, ov) {
  const stats = store.personalStats;
  const cfg = store.getGitHubConfig();
  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box wide" role="dialog" aria-label="个人修改管理与 GitHub 同步">
        <div class="modal-head">
          <h2>个人修改管理 & 云端同步</h2>
          <button class="btn icon-only ghost" data-close-overlay aria-label="关闭">${icon("x", 18)}</button>
        </div>
        <div class="modal-body">
          <div class="metric-strip">
            <div class="metric-box"><small>本地新增记录</small><b style="color:var(--good-ink)">${stats.added}</b></div>
            <div class="metric-box"><small>本地修订记录</small><b style="color:var(--brand)">${stats.modified}</b></div>
            <div class="metric-box"><small>本地删除标记</small><b style="color:var(--danger-ink)">${stats.deleted}</b></div>
            <div class="metric-box"><small>产品个人备注</small><b>${stats.notes}</b></div>
          </div>

          <div class="info-block">
            <strong>方式 A：浏览器本地私有维护（无需配置）</strong>
            <p>您通过「上传 Excel」「新增/编辑记录」所做的修改会自动保存在本机浏览器中，并与每周一 09:00 CST 自动抓取的公开基线叠加展示。随时可导出最新 Excel 或 JSON 备份。</p>
          </div>

          <div class="info-block" style="gap:10px">
            <strong>方式 B：一键同步个人修改到 GitHub 公开网页</strong>
            <p>如果您希望让所有访问公开网页的同事看到您的修改，可填入具备 <code>Contents: Read & Write</code> 权限的 GitHub Fine-grained PAT（仅保存在您本机浏览器，不上传任何第三方服务器）：</p>
            <div class="form-grid cols-3">
              <label class="field">GitHub 用户名
                <input class="input" id="gh-owner" value="${esc(cfg.owner)}" />
              </label>
              <label class="field">仓库名称
                <input class="input" id="gh-repo" value="${esc(cfg.repo)}" />
              </label>
              <label class="field">分支
                <input class="input" id="gh-branch" value="${esc(cfg.branch)}" />
              </label>
            </div>
            <label class="field">GitHub Personal Access Token（仅存本机）
              <input class="input" type="password" id="gh-token" placeholder="github_pat_... 或 ghp_..." value="${esc(cfg.token)}" />
            </label>
            <label class="field">本次提交说明
              <input class="input" id="gh-msg" placeholder="例如：更新 W52 渠道核价与终端周销量" value="chore(data): update freezer market records (${today()})" />
            </label>
            ${ov.syncError ? `<div class="alert-box error">${esc(ov.syncError)}</div>` : ""}
            ${ov.syncSuccess ? `<div class="alert-box success">${esc(ov.syncSuccess)}</div>` : ""}
            <div class="row between wrap">
              <small class="text-muted">或者：直接将 Excel 上传到仓库 <code>uploads/</code> 文件夹，GitHub Actions 将自动合并并发布。</small>
              <button class="btn primary" data-sync-github ${ov.syncing ? "disabled" : ""}>
                ${icon("github", 15)} ${ov.syncing ? "正在提交至 GitHub…" : "保存配置并同步到公开站"}
              </button>
            </div>
          </div>
        </div>
        <div class="modal-foot" style="justify-content:space-between">
          <button class="btn ghost" style="color:var(--danger-ink)" data-reset-personal ${!stats.total ? "disabled" : ""}>
            ${icon("trash", 14)} 清空本地个人修改（恢复公开基线）
          </button>
          <div class="row tight">
            <button class="btn" data-do-export="xlsx-all">${icon("spreadsheet", 14)} 导出当前 Excel</button>
            <button class="btn" data-close-overlay>关闭</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderProductNoteModal(model, currentNote) {
  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box" role="dialog" aria-label="编辑产品个人备注">
        <div class="modal-head">
          <h2>${esc(model)} · 个人产品备注</h2>
          <button class="btn icon-only ghost" data-close-overlay>${icon("x", 18)}</button>
        </div>
        <form id="product-note-form" data-model="${esc(model)}">
          <div class="modal-body">
            <p class="text-sm text-muted">备注仅保存在您本机浏览器，适合记录个人跟进事项、区域核价发现或渠道反馈。</p>
            <label class="field">备注内容
              <textarea class="textarea" rows="4" name="note" placeholder="输入个人备注（留空保存即清除）…">${esc(currentNote)}</textarea>
            </label>
          </div>
          <div class="modal-foot">
            <button class="btn" type="button" data-close-overlay>取消</button>
            <button class="btn primary" type="submit">${icon("save", 15)} 保存备注</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderMethodologyModal(store) {
  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box wide" role="dialog" aria-label="数据口径与自动化说明">
        <div class="modal-head">
          <h2>数据口径、每周一自动抓取与隐私说明</h2>
          <button class="btn icon-only ghost" data-close-overlay>${icon("x", 18)}</button>
        </div>
        <div class="modal-body">
          <div class="info-block">
            <strong>1. 每周一 09:00 CST 自动更新机制（GitHub Actions）</strong>
            <p>仓库已配置 <code>.github/workflows/weekly-update.yml</code>（定时规则 <code>0 1 * * 1</code> UTC = 北京时间每周一上午 09:00），同时支持在 GitHub Actions 页面一键手动触发：<br>
            · <b>40 组渠道报价抓取</b>：巡检 10 款核心型号在 Lowe’s、Home Depot、Best Buy、GE 官网的实售/折扣/活动期限，优先基准邮编 60601。<br>
            · <b>产品与渠道信息更新</b>：自动刷新公开评分、评论数、MSRP 锚点及渠道抓取健康度。<br>
            · <b>美国冷柜市场情报更新</b>：抓取 US Chest Freezer / GE Appliances / ENERGY STAR / 零售渠道促销相关行业快讯并归类。<br>
            · <b>零造假原则</b>：若目标站点触发区域门控或访问限制且无近期确切公开报价，严格标记为「待核实」并留空价格，绝不填充旧价或臆测值。</p>
          </div>
          <div class="info-block">
            <strong>2. 统计口径与建议零售价隔离</strong>
            <p>周报按周一至周日汇总。实售对比仅采信「已证实」单机折扣价或标价，排除信用卡返现、会员专享与分期月供。厂家建议零售价（MSRP）单独标注，不参与零售价差与环比计算。</p>
          </div>
          <div class="info-block">
            <strong>3. 公开数据脱敏与个人 Excel 上传安全</strong>
            <p>本公开站仅托管公开市场价格、渠道规格、公开评论洞察及公开汇总台账，<b>严禁包含</b>内部工厂成本、FOB 底价或员工隐私信息。您在页面中上传的个人 Excel/CSV 仅存于当前浏览器本地，只有当您主动点击「同步到 GitHub」或上传文件至仓库时才会公开。</p>
          </div>
          <div class="text-sm text-muted">基线数据版本：${esc(store.baseUpdatedAt || "2026-12-23")} · 公开基线记录：${store.baseRows.length} 条</div>
        </div>
        <div class="modal-foot">
          <button class="btn primary" data-close-overlay>我知道了</button>
        </div>
      </div>
    </div>
  `;
}

function renderCmdKModal(query, store) {
  const q = query.toLowerCase().trim();
  const prodHits = (store.products?.models || [])
    .filter((p) => !q || [p.model, p.brand, p.sellingPoints, p.capacityTier].join(" ").toLowerCase().includes(q))
    .slice(0, 5);
  const recHits = q
    ? store.rows
        .filter((r) => [r.model, r.channel, r.title, r.source, r.location].join(" ").toLowerCase().includes(q))
        .slice(0, 6)
    : [];

  return `
    <div class="backdrop" data-close-backdrop>
      <div class="modal-box" role="dialog" aria-label="全局快速检索">
        <div class="modal-head" style="padding:12px 16px">
          <div class="row" style="flex:1">
            ${icon("search", 17)}
            <input id="cmdk-input" class="input" style="border:0;box-shadow:none;padding:4px" placeholder="搜索型号、渠道、价格记录或功能（如 FCM22DLWW、Home Depot、60601）…" value="${esc(query)}" autofocus />
          </div>
          <button class="btn icon-only ghost" data-close-overlay>${icon("x", 18)}</button>
        </div>
        <div class="modal-body" style="padding:14px 16px;max-height:60vh">
          ${
            prodHits.length
              ? `<div>
                  <small class="text-muted" style="font-weight:700;display:block;margin-bottom:6px">产品型号快捷跳转</small>
                  <div class="feed-list">
                    ${prodHits
                      .map(
                        (p) => `
                      <button class="feed-item" style="padding:9px 12px" data-goto-model-trend="${esc(p.model)}">
                        ${renderModelCell(p.model, true)}
                        <span class="text-sm text-muted" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.sellingPoints)}</span>
                        <span class="badge brand">MSRP ${usd(p.msrp)}</span>
                      </button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
          ${
            recHits.length
              ? `<div>
                  <small class="text-muted" style="font-weight:700;display:block;margin-bottom:6px">匹配监测记录</small>
                  <div class="feed-list">
                    ${recHits
                      .map(
                        (r) => `
                      <button class="feed-item" style="padding:9px 12px" data-detail-id="${esc(r.id)}">
                        <div class="feed-copy">
                          <strong>${esc(r.model)} · ${esc(r.channel)} · ${esc(r.title)}</strong>
                          <small class="text-muted">${esc(r.date)} · ${priceOf(r) != null ? usd(priceOf(r)) : r.status}</small>
                        </div>
                      </button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>
    </div>
  `;
}

// Helper: execute file parse and update overlay state
export async function handleFileSelected(file, store, state, rerender) {
  try {
    const inspected = await inspectUploadedFile(file);
    state.overlay = {
      type: "import",
      fileName: inspected.fileName,
      kind: inspected.kind,
      sheets: inspected.sheets || null,
      activeSheet: inspected.defaultSheet || null,
      rawObjects: inspected.objects || null,
      replace: false,
      error: "",
      preview: null,
    };
    recomputeImportPreview(state, store);
  } catch (err) {
    state.overlay = {
      type: "import",
      fileName: file.name,
      error: err.message || "文件解析失败",
      preview: null,
    };
  }
  rerender();
}

export function recomputeImportPreview(state, store) {
  const ov = state.overlay;
  if (!ov || ov.type !== "import") return;
  try {
    let objects = ov.rawObjects;
    if (!objects && ov.sheets) {
      const sh = ov.sheets.find((s) => s.name === ov.activeSheet) || ov.sheets[0];
      objects = sheetGridToObjects(sh.rows, sh.name);
    }
    ov.preview = validateImportObjects(objects || [], store.rows, ov.fileName);
    ov.error = "";
  } catch (err) {
    ov.preview = null;
    ov.error = err.message || "无法解析所选工作表";
  }
}

export function handleExportAction(action, state, store, toast) {
  const week = state.week;
  const label = weekLabel(week).replace(/\s+/g, "");
  if (action === "xlsx-all") {
    exportRecordsXlsx(store.rows, `Haier美国卧式冷柜全量数据-${today()}.xlsx`, store, week);
    toast("已导出完整 Excel 工作簿 (.xlsx)");
  } else if (action === "html") {
    triggerDownload(
      `美国卧式冷柜市场周报-${label}.html`,
      buildExecutiveReportHTML(store.rows, week, store),
      "text/html"
    );
    toast("已生成离线可打印 HTML 周报");
  } else if (action === "csv-week") {
    triggerDownload(`美国冷柜本周记录-${label}.csv`, buildCSV(byWeek(store.rows, week)), "text/csv");
    toast("已导出本周 CSV 记录");
  } else if (action === "json") {
    triggerDownload(
      `Haier冷柜监测备份-${today()}.json`,
      JSON.stringify({ schemaVersion: 2, exportedAt: new Date().toISOString(), rows: store.rows }, null, 2),
      "application/json"
    );
    toast("已导出完整 JSON 数据备份");
  } else if (action === "template-xlsx") {
    exportTemplateXlsx();
    toast("已下载标准 Excel 导入模板");
  } else if (action === "template-csv") {
    triggerDownload("Haier美国冷柜监测导入模板.csv", buildCSV([]), "text/csv");
    toast("已下载标准 CSV 导入模板");
  }
}

export function extractEditorFormData(form) {
  const fd = new FormData(form);
  const rec = {};
  for (const [k, v] of fd.entries()) {
    const s = String(v).trim();
    if (!s) continue;
    rec[k] = NUM_COLS.includes(k) ? Number(s) : s;
  }
  if (!rec.id) rec.id = crypto.randomUUID ? crypto.randomUUID() : `usr-${Date.now()}`;
  if (rec.type !== "月度订单") delete rec.month;
  if (rec.type === "月度订单") {
    for (const k of ["units", "stock", "promotion", "start", "end", "current", "original", "sale", "msrp"]) {
      delete rec[k];
    }
  }
  const err = errorOf(rec);
  return { rec, err };
}
