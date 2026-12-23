// Main Application Controller — Routing, State, Event Delegation, Week Picker, Theme & Shortcuts
import { icon, esc } from "./icons.js";
import { MarketStore } from "./store.js";
import {
  MODELS,
  CHANNELS,
  availableWeeks,
  monday,
  day,
  weekLabel,
  today,
  byWeek,
  quoteList,
  pctOf,
  sorted,
  findings,
  filterRows,
} from "./analytics.js";
import { bindInteractiveCharts } from "./charts.js";
import { renderOverview } from "./views/overview.js";
import { renderPricing } from "./views/pricing.js";
import { renderProducts } from "./views/products.js";
import { renderChannels } from "./views/channels.js";
import { renderMarket } from "./views/market.js";
import { renderOperations } from "./views/operations.js";
import { renderRecords } from "./views/records.js";
import {
  renderOverlay,
  handleFileSelected,
  recomputeImportPreview,
  handleExportAction,
  extractEditorFormData,
} from "./modals.js";
import { exportRecordsXlsx, buildCSV, triggerDownload } from "./exporter.js";

const TABS = [
  { id: "overview", label: "周报总览", ico: "dashboard", title: "美国卧式冷柜市场周报", sub: "10 款核心型号 × 4 大美国渠道实时价格、周环比异动与经营决策洞察" },
  { id: "pricing", label: "价格追踪", ico: "trend", title: "多渠道历史价格追踪", sub: "跨周实售走势、MSRP 折让幅度与历史采价台账" },
  { id: "products", label: "产品信息库", ico: "box", title: "GE & Hotpoint 产品信息库", sub: "10 款核心型谱规格、4,414 条用户原声 VOC 与 20+ 竞品配置对阵" },
  { id: "channels", label: "渠道信息", ico: "store", title: "美国主力渠道情报", sub: "Lowe’s、Home Depot、Best Buy、GE 官网品牌结构、促销机制与 40 组监控源" },
  { id: "market", label: "美国冷柜市场", ico: "globe", title: "美国冷柜市场全景与快讯", sub: "每周一自动抓取行业动态、容积段格局、结构性趋势与季节性脉冲" },
  { id: "operations", label: "促销与经营", ico: "calendar", title: "促销日历与经营分析", sub: "活动截止日历、2025 vs 2026 月度订单曲线、周销量与库存覆盖周数" },
  { id: "records", label: "监测记录库", ico: "table", title: "全量监测记录工作台", sub: "检索、筛选、个人编辑与批量 Excel 导入导出" },
];

const store = new MarketStore();

const state = {
  tab: "overview",
  week: "2026-12-21",
  weekPickerOpen: false,
  theme: localStorage.getItem("haier_freezer_theme") || "light",

  // Overview state
  chartMode: 0,
  chartGroup: "GE",
  selectedModel: "FCM16SLWW",
  mutedChannels: [],
  wowExpanded: false,
  wowFilter: "全部",
  wowModel: "",
  wowChannel: "",
  matrixFilter: { query: "", brand: "", channel: "", onlySale: false },

  // Pricing tab state
  trendChannel: "",
  trendRange: "全部历史",
  includePending: false,

  // Products tab state
  productSub: "gallery",
  productBrand: "",
  compQuery: "",

  // Channels tab state
  catalogChannel: "",

  // Market tab state
  marketCategory: "全部",

  // Operations tab state
  opsSub: "calendar",
  calMonth: "2026-12",
  calDay: "",
  calFilter: { model: "", channel: "", status: "" },
  opsFilter: { model: "", channel: "" },
  opsSignalTab: "渠道策略",

  // Records tab state
  recFilter: { model: "", channel: "", type: "", status: "", from: "", to: "", query: "" },
  recPage: 0,

  // Active overlay (drawer/modal)
  overlay: null,
  lastListOverlay: null,
};

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  localStorage.setItem("haier_freezer_theme", state.theme);
}

function toast(msg) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = "toast-item";
  el.innerHTML = `${icon("checkCircle", 16)} <span>${esc(msg)}</span>`;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function getLatestDate() {
  return sorted(store.rows.filter((r) => r.type !== "月度订单"))[0]?.date || today();
}

function renderWeekPicker() {
  const weeks = availableWeeks(store.rows);
  const end = day(state.week, 6);
  const rangeStr = `${state.week.replaceAll("-", ".")} – ${(state.week.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end).replaceAll("-", ".")}`;

  return `
    <div class="week-picker" id="week-picker-root">
      <button class="wp-arrow" data-week-shift="-7" title="上一周" aria-label="上一周">${icon("chevLeft", 16)}</button>
      <button class="wp-main" data-toggle-wp aria-expanded="${state.weekPickerOpen}">
        ${icon("calendar", 15)}
        <span>${rangeStr}</span>
        ${icon("chevDown", 14)}
      </button>
      <button class="wp-arrow" data-week-shift="7" title="下一周" aria-label="下一周">${icon("chevRight", 16)}</button>
      ${
        state.weekPickerOpen
          ? `<div class="week-popover">
              <label>定位任意日期所在周
                <input type="date" class="input" value="${state.week}" data-wp-date />
              </label>
              <button class="link-btn" data-wp-select="${monday(getLatestDate())}">跳回最新有数据周 (${weekLabel(getLatestDate())})</button>
              <small class="text-muted" style="font-weight:700">已有监测记录的周次</small>
              <div class="week-list">
                ${weeks
                  .map(
                    (w) => `
                  <button class="${w === state.week ? "selected" : ""}" data-wp-select="${w}">
                    <b>${weekLabel(w)}</b>
                    <span>${w.slice(5)} 至 ${day(w, 6).slice(5)}</span>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }
    </div>
  `;
}

function renderApp() {
  const root = document.getElementById("app");
  const activeTab = TABS.find((t) => t.id === state.tab) || TABS[0];
  const pStats = store.personalStats;
  const latest = getLatestDate();
  const lastBatch = store.batches[0];
  const batchStamp = lastBatch?.date || latest;

  let bodyHTML = "";
  if (state.tab === "overview") bodyHTML = renderOverview(state, store);
  else if (state.tab === "pricing") bodyHTML = renderPricing(state, store);
  else if (state.tab === "products") bodyHTML = renderProducts(state, store);
  else if (state.tab === "channels") bodyHTML = renderChannels(state, store);
  else if (state.tab === "market") bodyHTML = renderMarket(state, store);
  else if (state.tab === "operations") bodyHTML = renderOperations(state, store);
  else if (state.tab === "records") bodyHTML = renderRecords(state, store);

  root.innerHTML = `
    <header class="site-header">
      <div class="container">
        <div class="header-top">
          <button class="brand-lockup" data-go-tab="overview">
            <span class="brand-mark">US</span>
            <span class="brand-text">
              <strong>Haier US Freezer Market</strong>
              <span>美国卧式冷柜市场周报与渠道价格情报平台</span>
            </span>
          </button>

          <div class="header-actions">
            <span class="freshness-pill" title="GitHub Actions 每周一北京时间 09:00 自动执行全渠道与市场抓取">
              <span class="pulse-dot"></span>
              每周一 09:00 自动更新 · 最新 ${esc(batchStamp)}
            </span>

            ${
              pStats.total > 0
                ? `<button class="local-edit-pill" data-open-personal title="查看个人修改并同步至 GitHub">
                    ${icon("sparkles", 13)} 个人修改 (${pStats.total})
                  </button>`
                : ""
            }

            <button class="btn sm ghost hide-sm" data-open-cmdk title="全局快速检索 (⌘K)">
              ${icon("search", 15)} 检索 <kbd style="font-size:11px;opacity:.6;margin-left:3px">⌘K</kbd>
            </button>
            <button class="btn sm" data-open-import>
              ${icon("upload", 15)} 上传 Excel
            </button>
            <button class="btn sm primary" data-open-add>
              ${icon("plus", 15)} <span class="hide-sm">新增记录</span>
            </button>
            <button class="btn icon-only sm ghost" data-toggle-theme title="切换明暗主题" aria-label="切换主题">
              ${icon(state.theme === "dark" ? "sun" : "moon", 16)}
            </button>
          </div>
        </div>
      </div>

      <div class="nav-rail-wrap">
        <div class="container">
          <nav class="nav-rail" aria-label="主导航">
            ${TABS.map((t) => {
              let badge = "";
              if (t.id === "products") badge = `<span class="nav-count">${store.products?.models?.length || 10}</span>`;
              else if (t.id === "market") badge = `<span class="nav-count">${store.market?.news?.length || 0}</span>`;
              else if (t.id === "records") badge = `<span class="nav-count">${store.rows.length}</span>`;
              return `
                <button class="nav-tab ${state.tab === t.id ? "active" : ""}" data-go-tab="${t.id}" aria-current="${state.tab === t.id ? "page" : "false"}">
                  ${icon(t.ico, 15)}
                  <span>${t.label}</span>
                  ${badge}
                </button>`;
            }).join("")}
          </nav>
        </div>
      </div>
    </header>

    <main class="container main-content">
      <div class="page-hero">
        <div class="page-hero-left">
          <div class="page-title-row">
            <h1>${activeTab.title}</h1>
            ${state.tab !== "records" && state.tab !== "products" ? `<span class="week-tag">${weekLabel(state.week)}</span>` : ""}
          </div>
          <p class="page-subtitle">${activeTab.sub}</p>
        </div>
        <div class="page-hero-right">
          ${state.tab !== "records" && state.tab !== "products" ? renderWeekPicker() : ""}
          <button class="btn" data-open-personal>
            ${icon("github", 15)} <span class="hide-sm">个人修改/同步</span>
          </button>
          <button class="btn" data-open-export>
            ${icon("download", 15)} 导出 Excel / 周报
          </button>
        </div>
      </div>

      ${bodyHTML}

      <footer class="site-footer">
        <div class="row wrap tight">
          <span>${icon("shield", 14)} 公开站点已脱敏（无内部成本/FOB）</span>
          <span>·</span>
          <span>数据截至 ${esc(latest)} · 美国市场 · USD</span>
        </div>
        <div class="row tight">
          <button class="link-btn" data-open-methodology>${icon("book", 14)} 数据口径与自动抓取说明</button>
          <span>·</span>
          <a class="link-btn" href="https://github.com/zhang-nagato/Haier-US-Freezer-Market" target="_blank" rel="noopener noreferrer">${icon("github", 14)} GitHub 仓库</a>
        </div>
      </footer>
    </main>
  `;

  bindInteractiveCharts(
    root,
    (recId) => openDetailById(recId),
    (monthStr) => openOrderMonthList(monthStr)
  );
  renderOverlayRoot();
}

function renderOverlayRoot() {
  const ovRoot = document.getElementById("overlay-root");
  if (!ovRoot) return;
  ovRoot.innerHTML = renderOverlay(state, store);
  bindOverlayEvents(ovRoot);
}

function openDetailById(id, returnModal = false) {
  const r = store.rows.find((x) => x.id === id);
  if (!r) return;
  state.overlay = { type: "detail", record: r, returnModal };
  renderOverlayRoot();
}

function openOrderMonthList(monthStr) {
  const matched = store.rows.filter(
    (r) =>
      r.type === "月度订单" &&
      r.month === monthStr &&
      (!state.opsFilter.model || r.model === state.opsFilter.model)
  );
  const sum = matched.reduce((s, r) => s + (r.orders || 0), 0);
  const listOv = {
    type: "list",
    title: `${monthStr} 月度订单明细`,
    note: `共 ${matched.length} 款型号，合计 ${sum.toLocaleString("en-US")} 台。`,
    items: matched,
  };
  state.lastListOverlay = listOv;
  state.overlay = listOv;
  renderOverlayRoot();
}

function openEditor(mode, record) {
  state.overlay = { type: "editor", mode, record, error: "" };
  renderOverlayRoot();
}

function bindOverlayEvents(ovRoot) {
  // Dropzone & file input
  const dropzone = ovRoot.querySelector("#file-dropzone");
  const fileInput = ovRoot.querySelector("#hidden-file-input");
  const pickBtn = ovRoot.querySelector("#pick-upload-btn");
  if (pickBtn && fileInput) {
    pickBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      fileInput.click();
    });
  }
  if (dropzone && fileInput) {
    dropzone.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      fileInput.click();
    });
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      const f = e.dataTransfer?.files?.[0];
      if (f) handleFileSelected(f, store, state, renderOverlayRoot);
    });
    fileInput.addEventListener("change", () => {
      const f = fileInput.files?.[0];
      if (f) handleFileSelected(f, store, state, renderOverlayRoot);
      fileInput.value = "";
    });
  }

  // Record editor form submit
  const editorForm = ovRoot.querySelector("#record-editor-form");
  if (editorForm) {
    editorForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const { rec, err } = extractEditorFormData(editorForm);
      if (err) {
        state.overlay.error = err;
        state.overlay.record = rec;
        renderOverlayRoot();
        return;
      }
      store.upsertRecords([rec]);
      if (rec.type !== "月度订单" && state.tab !== "records") {
        state.week = monday(rec.date);
      }
      state.overlay = null;
      toast("记录已保存至个人工作台");
      renderApp();
    });
  }

  // Product personal note form
  const noteForm = ovRoot.querySelector("#product-note-form");
  if (noteForm) {
    noteForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const model = noteForm.dataset.model;
      const val = new FormData(noteForm).get("note") || "";
      store.setProductNote(model, String(val));
      state.overlay = null;
      toast(`已更新 ${model} 个人备注`);
      renderApp();
    });
  }

  // Cmd+K input live filter
  const cmdkInput = ovRoot.querySelector("#cmdk-input");
  if (cmdkInput) {
    cmdkInput.focus();
    const len = cmdkInput.value.length;
    cmdkInput.setSelectionRange(len, len);
    cmdkInput.addEventListener("input", () => {
      state.overlay.query = cmdkInput.value;
      renderOverlayRoot();
    });
  }
}

// =========================================================================
// Global Event Delegation
// =========================================================================
document.addEventListener("click", async (e) => {
  const t = e.target;

  // Close week picker if clicking outside
  if (state.weekPickerOpen && !t.closest("#week-picker-root")) {
    state.weekPickerOpen = false;
    renderApp();
    return;
  }

  // Close overlay backdrop
  if (t.matches("[data-close-backdrop]")) {
    state.overlay = null;
    renderOverlayRoot();
    return;
  }

  const btn = t.closest("button, a");
  if (!btn) return;

  if (btn.hasAttribute("data-close-overlay")) {
    state.overlay = null;
    renderOverlayRoot();
    return;
  }

  if (btn.hasAttribute("data-toggle-theme")) {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme();
    renderApp();
    return;
  }

  // Navigation tabs
  if (btn.hasAttribute("data-go-tab")) {
    state.tab = btn.dataset.goTab;
    state.overlay = null;
    state.weekPickerOpen = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderApp();
    return;
  }

  // Week Picker actions
  if (btn.hasAttribute("data-toggle-wp")) {
    state.weekPickerOpen = !state.weekPickerOpen;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-week-shift")) {
    state.week = monday(day(state.week, Number(btn.dataset.weekShift)));
    state.calMonth = day(state.week, 3).slice(0, 7);
    state.weekPickerOpen = false;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-wp-select")) {
    state.week = monday(btn.dataset.wpSelect);
    state.calMonth = day(state.week, 3).slice(0, 7);
    state.weekPickerOpen = false;
    renderApp();
    return;
  }

  // Header & Overlay triggers
  if (btn.hasAttribute("data-open-import")) {
    state.overlay = { type: "import", fileName: "", error: "", preview: null };
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-open-export")) {
    state.overlay = { type: "export" };
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-open-personal")) {
    state.overlay = { type: "personal" };
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-open-methodology")) {
    state.overlay = { type: "methodology" };
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-open-cmdk")) {
    state.overlay = { type: "cmdk", query: "" };
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-open-add")) {
    openEditor("新增", {
      model: state.tab === "pricing" ? state.selectedModel : MODELS[0],
      channel: CHANNELS[0],
      type: "价格监测",
      date: today(),
      status: "已证实",
    });
    return;
  }
  if (btn.hasAttribute("data-add-for-model")) {
    openEditor("新增", {
      model: btn.dataset.addForModel,
      channel: state.trendChannel || CHANNELS[0],
      type: "价格监测",
      date: today(),
      status: "已证实",
    });
    return;
  }
  if (btn.hasAttribute("data-add-preset")) {
    const preset = btn.dataset.addPreset;
    openEditor("新增", {
      model: MODELS[0],
      channel: CHANNELS[0],
      type: preset === "promo" ? "促销活动" : "销售表现",
      date: today(),
      status: "已证实",
    });
    return;
  }

  // Overview interactions
  if (btn.hasAttribute("data-kpi-click")) {
    const idx = Number(btn.dataset.kpiClick);
    const wkRows = byWeek(store.rows, state.week);
    const quotes = quoteList(wkRows);
    if (idx === 0) {
      document.getElementById("price-matrix-section")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (idx === 1) {
      const ov = {
        type: "list",
        title: "本周各渠道监测记录",
        note: "按主力渠道排序展示本周采集记录。",
        items: sorted(wkRows.filter((r) => CHANNELS.includes(r.channel))),
      };
      state.lastListOverlay = ov;
      state.overlay = ov;
      renderOverlayRoot();
      return;
    }
    const promos = quotes.filter((r) => pctOf(r) > 0).sort((a, b) => pctOf(b) - pctOf(a));
    if (idx === 3 && promos[0]) {
      openDetailById(promos[0].id);
      return;
    }
    const ov = {
      type: "list",
      title: "本周已证实促销报价",
      note: "仅统计同条记录同时包含原价与折扣价的已证实报价。",
      items: promos,
    };
    state.lastListOverlay = ov;
    state.overlay = ov;
    renderOverlayRoot();
    return;
  }

  if (btn.hasAttribute("data-chart-mode")) {
    state.chartMode = Number(btn.dataset.chartMode);
    state.mutedChannels = [];
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-chart-toggle")) {
    const ch = btn.dataset.chartToggle;
    state.mutedChannels = state.mutedChannels.includes(ch)
      ? state.mutedChannels.filter((x) => x !== ch)
      : [...state.mutedChannels, ch];
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-finding-idx")) {
    const wkRows = byWeek(store.rows, state.week);
    const f = findings(wkRows, state.week, store.rows)[Number(btn.dataset.findingIdx)];
    if (f) {
      const ov = { type: "list", title: f.title, note: f.body, items: f.refs };
      state.lastListOverlay = ov;
      state.overlay = ov;
      renderOverlayRoot();
    }
    return;
  }
  if (btn.hasAttribute("data-open-highlights")) {
    const wkRows = byWeek(store.rows, state.week);
    const allRefs = Array.from(new Set(findings(wkRows, state.week, store.rows).flatMap((f) => f.refs)));
    const ov = { type: "list", title: "本周全部重点变化依据", note: "点击单条记录查看完整证据与编辑。", items: allRefs };
    state.lastListOverlay = ov;
    state.overlay = ov;
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-toggle-wow")) {
    state.wowExpanded = !state.wowExpanded;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-wow-quick")) {
    state.wowFilter = btn.dataset.wowQuick;
    state.wowExpanded = true;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-wow-filter")) {
    state.wowFilter = btn.dataset.wowFilter;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-matrix-sale")) {
    state.matrixFilter.onlySale = !state.matrixFilter.onlySale;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-matrix-reset")) {
    state.matrixFilter = { query: "", brand: "", channel: "", onlySale: false };
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-go-records-week")) {
    state.tab = "records";
    state.recFilter = {
      model: "",
      channel: "",
      type: "",
      status: "",
      from: state.week,
      to: day(state.week, 6),
      query: "",
    };
    state.recPage = 0;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-goto-model-trend")) {
    state.selectedModel = btn.dataset.gotoModelTrend;
    state.tab = "pricing";
    state.overlay = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderApp();
    return;
  }

  // Pricing tab
  if (btn.hasAttribute("data-select-model")) {
    state.selectedModel = btn.dataset.selectModel;
    state.mutedChannels = [];
    renderApp();
    return;
  }

  // Products tab
  if (btn.hasAttribute("data-prod-sub")) {
    state.productSub = btn.dataset.prodSub;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-edit-product-note")) {
    state.overlay = { type: "productNote", model: btn.dataset.editProductNote };
    renderOverlayRoot();
    return;
  }

  // Market tab
  if (btn.hasAttribute("data-mkt-cat")) {
    state.marketCategory = btn.dataset.mktCat;
    renderApp();
    return;
  }

  // Operations tab
  if (btn.hasAttribute("data-ops-sub")) {
    state.opsSub = btn.dataset.opsSub;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-cal-shift")) {
    const dt = new Date(state.calMonth + "-01T00:00:00Z");
    dt.setUTCMonth(dt.getUTCMonth() + Number(btn.dataset.calShift));
    state.calMonth = dt.toISOString().slice(0, 7);
    state.calDay = "";
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-cal-day")) {
    const d = btn.dataset.calDay;
    state.calDay = d === state.calDay ? "" : d;
    if (d && !d.startsWith(state.calMonth)) state.calMonth = d.slice(0, 7);
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-ops-sig")) {
    state.opsSignalTab = btn.dataset.opsSig;
    renderApp();
    return;
  }

  // Records tab
  if (btn.hasAttribute("data-rec-reset")) {
    state.recFilter = { model: "", channel: "", type: "", status: "", from: "", to: "", query: "" };
    state.recPage = 0;
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-rec-page")) {
    state.recPage = Math.max(0, Number(btn.dataset.recPage));
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-export-filtered")) {
    const matched = sorted(filterRows(store.rows, state.recFilter));
    if (btn.dataset.exportFiltered === "xlsx") {
      exportRecordsXlsx(matched, `Haier筛选记录-${today()}.xlsx`);
      toast(`已导出 ${matched.length} 条筛选记录 (Excel)`);
    } else {
      triggerDownload(`Haier筛选记录-${today()}.csv`, buildCSV(matched), "text/csv");
      toast(`已导出 ${matched.length} 条筛选记录 (CSV)`);
    }
    return;
  }

  // Detail / Edit / Copy / Delete
  if (btn.hasAttribute("data-detail-id")) {
    openDetailById(btn.dataset.detailId, false);
    return;
  }
  if (btn.hasAttribute("data-detail-from-list")) {
    openDetailById(btn.dataset.detailFromList, true);
    return;
  }
  if (btn.hasAttribute("data-return-list")) {
    state.overlay = state.lastListOverlay;
    renderOverlayRoot();
    return;
  }
  if (btn.hasAttribute("data-edit-id")) {
    const rec = store.rows.find((x) => x.id === btn.dataset.editId);
    if (rec) openEditor("编辑", { ...rec });
    return;
  }
  if (btn.hasAttribute("data-copy-id")) {
    const rec = store.rows.find((x) => x.id === btn.dataset.copyId);
    if (rec) {
      openEditor("复用", {
        ...rec,
        id: "",
        date: today(),
        status: "待核实",
        start: "",
        end: "",
        units: undefined,
        stock: undefined,
        orders: undefined,
        month: "",
      });
    }
    return;
  }
  if (btn.hasAttribute("data-delete-record")) {
    const id = btn.dataset.deleteRecord;
    if (confirm("确认从个人工作台中删除这条记录吗？")) {
      store.deleteRecords([id]);
      state.overlay = null;
      toast("记录已删除");
      renderApp();
    }
    return;
  }

  // Import & Export actions
  if (btn.hasAttribute("data-dl-template")) {
    handleExportAction(`template-${btn.dataset.dlTemplate}`, state, store, toast);
    return;
  }
  if (btn.hasAttribute("data-confirm-import")) {
    const ov = state.overlay;
    if (!ov?.preview) return;
    const items = [...ov.preview.fresh, ...(ov.replace ? ov.preview.changes : [])];
    if (!items.length) return;
    store.upsertRecords(items);
    const newestDt = sorted(items.filter((r) => r.type !== "月度订单"))[0]?.date;
    if (newestDt) state.week = monday(newestDt);
    state.overlay = null;
    state.tab = "records";
    toast(`成功导入 ${items.length} 条记录`);
    renderApp();
    return;
  }
  if (btn.hasAttribute("data-do-export")) {
    handleExportAction(btn.dataset.doExport, state, store, toast);
    state.overlay = null;
    renderOverlayRoot();
    return;
  }

  // Personal sync / reset
  if (btn.hasAttribute("data-reset-personal")) {
    if (confirm("确定要清空当前浏览器中的所有个人修改和上传记录，并恢复公开站基线吗？")) {
      store.resetPersonal();
      state.overlay = null;
      toast("已恢复至公开站基线数据");
      renderApp();
    }
    return;
  }
  if (btn.hasAttribute("data-sync-github")) {
    const owner = document.getElementById("gh-owner")?.value.trim();
    const repo = document.getElementById("gh-repo")?.value.trim();
    const branch = document.getElementById("gh-branch")?.value.trim() || "main";
    const token = document.getElementById("gh-token")?.value.trim();
    const msg = document.getElementById("gh-msg")?.value.trim();
    store.saveGitHubConfig({ owner, repo, branch, token });
    state.overlay.syncing = true;
    state.overlay.syncError = "";
    state.overlay.syncSuccess = "";
    renderOverlayRoot();
    try {
      await store.syncToGitHub(msg);
      state.overlay.syncing = false;
      state.overlay.syncSuccess = "已成功提交到 GitHub 仓库！GitHub Pages 将在约 1 分钟内自动更新。";
      toast("已成功同步至 GitHub 公开站");
      renderApp();
    } catch (err) {
      state.overlay.syncing = false;
      state.overlay.syncError = err.message;
      renderOverlayRoot();
    }
    return;
  }
});

// Change / Input bindings
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.hasAttribute("data-wp-date") && el.value) {
    state.week = monday(el.value);
    state.calMonth = day(state.week, 3).slice(0, 7);
    state.weekPickerOpen = false;
    renderApp();
  } else if (el.hasAttribute("data-ov-brand")) {
    state.chartGroup = el.value;
    state.mutedChannels = [];
    renderApp();
  } else if (el.hasAttribute("data-ov-model")) {
    state.selectedModel = el.value;
    state.mutedChannels = [];
    renderApp();
  } else if (el.hasAttribute("data-wow-model")) {
    state.wowModel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-wow-channel")) {
    state.wowChannel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-matrix-brand")) {
    state.matrixFilter.brand = el.value;
    renderApp();
  } else if (el.hasAttribute("data-matrix-channel")) {
    state.matrixFilter.channel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-trend-channel")) {
    state.trendChannel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-trend-range")) {
    state.trendRange = el.value;
    renderApp();
  } else if (el.hasAttribute("data-trend-pending")) {
    state.includePending = el.checked;
    renderApp();
  } else if (el.hasAttribute("data-prod-brand")) {
    state.productBrand = el.value;
    renderApp();
  } else if (el.hasAttribute("data-catalog-channel")) {
    state.catalogChannel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-cal-model")) {
    state.calFilter.model = el.value;
    renderApp();
  } else if (el.hasAttribute("data-cal-channel")) {
    state.calFilter.channel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-cal-status")) {
    state.calFilter.status = el.value;
    renderApp();
  } else if (el.hasAttribute("data-ops-model")) {
    state.opsFilter.model = el.value;
    renderApp();
  } else if (el.hasAttribute("data-ops-channel")) {
    state.opsFilter.channel = el.value;
    renderApp();
  } else if (el.hasAttribute("data-rec-f")) {
    state.recFilter[el.dataset.recF] = el.value;
    state.recPage = 0;
    renderApp();
  } else if (el.hasAttribute("data-import-sheet")) {
    state.overlay.activeSheet = el.value;
    recomputeImportPreview(state, store);
    renderOverlayRoot();
  } else if (el.hasAttribute("data-import-replace")) {
    state.overlay.replace = el.checked;
    renderOverlayRoot();
  }
});

// Live typing filters (debounced lightly so caret stays smooth)
let inputTimer = null;
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.hasAttribute("data-matrix-q") || el.hasAttribute("data-comp-q") || (el.hasAttribute("data-rec-f") && el.dataset.recF === "query")) {
    const val = el.value;
    const attr = el.hasAttribute("data-matrix-q")
      ? "matrix"
      : el.hasAttribute("data-comp-q")
        ? "comp"
        : "rec";
    clearTimeout(inputTimer);
    inputTimer = setTimeout(() => {
      if (attr === "matrix") state.matrixFilter.query = val;
      else if (attr === "comp") state.compQuery = val;
      else {
        state.recFilter.query = val;
        state.recPage = 0;
      }
      renderApp();
      const selector =
        attr === "matrix" ? "[data-matrix-q]" : attr === "comp" ? "[data-comp-q]" : '[data-rec-f="query"]';
      const nextEl = document.querySelector(selector);
      if (nextEl) {
        nextEl.focus();
        nextEl.setSelectionRange(val.length, val.length);
      }
    }, 160);
  }
});

// Keyboard shortcuts: Cmd/Ctrl+K and Escape
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    state.overlay = state.overlay?.type === "cmdk" ? null : { type: "cmdk", query: "" };
    renderOverlayRoot();
  } else if (e.key === "Escape") {
    if (state.overlay) {
      state.overlay = null;
      renderOverlayRoot();
    } else if (state.weekPickerOpen) {
      state.weekPickerOpen = false;
      renderApp();
    }
  }
});

// Boot application
(async function init() {
  applyTheme();
  try {
    await store.load();
    const weeks = availableWeeks(store.rows);
    if (weeks.length) {
      state.week = weeks[0];
      state.calMonth = day(state.week, 3).slice(0, 7);
    }
    renderApp();
  } catch (err) {
    document.getElementById("app").innerHTML = `
      <div class="boot-loader">
        <strong style="color:var(--danger-ink)">数据载入失败</strong>
        <p>${esc(err.message)}</p>
        <p class="text-sm">请通过 HTTP 服务器或 GitHub Pages 访问（直接双击 file:// 可能受浏览器安全策略限制）。</p>
      </div>
    `;
  }
})();
