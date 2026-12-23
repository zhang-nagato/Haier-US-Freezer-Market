// Data Store: loads public JSON baselines + overlays browser-persisted personal edits,
// uploaded Excel records, and optional GitHub direct-commit sync.

const STORAGE_KEY = "haier_us_freezer_personal_v1";
const GH_CFG_KEY = "haier_us_freezer_gh_sync_v1";

function loadOverlay() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { upserts: {}, deleted: [], productNotes: {}, updatedAt: null };
    const parsed = JSON.parse(raw);
    return {
      upserts: parsed.upserts || {},
      deleted: Array.isArray(parsed.deleted) ? parsed.deleted : [],
      productNotes: parsed.productNotes || {},
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return { upserts: {}, deleted: [], productNotes: {}, updatedAt: null };
  }
}

function saveOverlay(overlay) {
  overlay.updatedAt = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(overlay));
}

export class MarketStore {
  constructor() {
    this.baseRows = [];
    this.baseUpdatedAt = "";
    this.batches = [];
    this.catalog = [];
    this.products = null;
    this.channels = null;
    this.market = null;
    this.overlay = loadOverlay();
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this);
  }

  async load() {
    const bust = `?v=${Date.now()}`;
    const [recRes, batchRes, catRes, prodRes, chRes, mktRes] = await Promise.all([
      fetch("./data/records.json" + bust, { cache: "no-store" }),
      fetch("./data/batches.json" + bust, { cache: "no-store" }),
      fetch("./data/catalog.json" + bust, { cache: "no-store" }),
      fetch("./data/products.json" + bust, { cache: "no-store" }),
      fetch("./data/channels.json" + bust, { cache: "no-store" }),
      fetch("./data/market.json" + bust, { cache: "no-store" }),
    ]);

    const recJson = await recRes.json();
    this.baseRows = Array.isArray(recJson) ? recJson : recJson.rows || [];
    this.baseUpdatedAt = recJson.updatedAt || "";

    const batchJson = await batchRes.json();
    this.batches = batchJson.batches || [];

    this.catalog = await catRes.json();
    this.products = await prodRes.json();
    this.channels = await chRes.json();
    this.market = await mktRes.json();

    this.emit();
  }

  get rows() {
    const delSet = new Set(this.overlay.deleted);
    const map = new Map();
    for (const r of this.baseRows) {
      if (!delSet.has(r.id)) map.set(r.id, r);
    }
    for (const [id, r] of Object.entries(this.overlay.upserts)) {
      if (!delSet.has(id)) map.set(id, r);
    }
    return [...map.values()];
  }

  isPersonalEdit(id) {
    return Object.hasOwn(this.overlay.upserts, id);
  }

  isBaseRecord(id) {
    return this.baseRows.some((r) => r.id === id);
  }

  get personalStats() {
    const baseIds = new Set(this.baseRows.map((r) => r.id));
    let added = 0;
    let modified = 0;
    for (const id of Object.keys(this.overlay.upserts)) {
      if (baseIds.has(id)) modified++;
      else added++;
    }
    const deleted = this.overlay.deleted.filter((id) => baseIds.has(id)).length;
    const notes = Object.keys(this.overlay.productNotes).length;
    return { added, modified, deleted, notes, total: added + modified + deleted + notes };
  }

  upsertRecords(entries) {
    const delSet = new Set(this.overlay.deleted);
    for (const entry of entries) {
      delSet.delete(entry.id);
      this.overlay.upserts[entry.id] = entry;
    }
    this.overlay.deleted = [...delSet];
    saveOverlay(this.overlay);
    this.emit();
  }

  deleteRecords(ids) {
    const baseIds = new Set(this.baseRows.map((r) => r.id));
    const delSet = new Set(this.overlay.deleted);
    for (const id of ids) {
      delete this.overlay.upserts[id];
      if (baseIds.has(id)) delSet.add(id);
    }
    this.overlay.deleted = [...delSet];
    saveOverlay(this.overlay);
    this.emit();
  }

  setProductNote(model, note) {
    if (note && note.trim()) this.overlay.productNotes[model] = note.trim();
    else delete this.overlay.productNotes[model];
    saveOverlay(this.overlay);
    this.emit();
  }

  getProductNote(model) {
    return this.overlay.productNotes[model] || "";
  }

  resetPersonal() {
    this.overlay = { upserts: {}, deleted: [], productNotes: {}, updatedAt: null };
    localStorage.removeItem(STORAGE_KEY);
    this.emit();
  }

  // GitHub direct sync configuration (stored strictly in local browser storage)
  getGitHubConfig() {
    try {
      const cfg = JSON.parse(localStorage.getItem(GH_CFG_KEY) || "{}");
      return {
        owner: cfg.owner || "zhang-nagato",
        repo: cfg.repo || "Haier-US-Freezer-Market",
        branch: cfg.branch || "main",
        token: cfg.token || "",
      };
    } catch {
      return { owner: "zhang-nagato", repo: "Haier-US-Freezer-Market", branch: "main", token: "" };
    }
  }

  saveGitHubConfig(cfg) {
    localStorage.setItem(GH_CFG_KEY, JSON.stringify(cfg));
  }

  async syncToGitHub(commitMessage) {
    const cfg = this.getGitHubConfig();
    if (!cfg.token) throw new Error("请先填入拥有 repo 写权限的 GitHub Personal Access Token");
    const apiBase = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/data/records.json`;
    const headers = {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };

    const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(cfg.branch)}`, { headers });
    if (!getRes.ok) {
      const err = await getRes.json().catch(() => ({}));
      throw new Error(`读取仓库文件失败 (${getRes.status}): ${err.message || "请检查 Token 权限与仓库名"}`);
    }
    const meta = await getRes.json();

    const payload = {
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      source: "web-personal-sync",
      rows: this.rows,
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    const bytes = new TextEncoder().encode(jsonStr);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const contentB64 = btoa(binary);

    const putRes = await fetch(apiBase, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: commitMessage || `chore(data): sync personal updates (${new Date().toISOString().slice(0, 10)})`,
        content: contentB64,
        sha: meta.sha,
        branch: cfg.branch,
      }),
    });
    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(`同步提交失败 (${putRes.status}): ${err.message || "请重试"}`);
    }
    const committed = await putRes.json();
    // Refresh baseline to match synced state and clear local diff overlay
    this.baseRows = this.rows;
    this.baseUpdatedAt = payload.updatedAt;
    this.overlay.upserts = {};
    this.overlay.deleted = [];
    saveOverlay(this.overlay);
    this.emit();
    return committed;
  }
}
