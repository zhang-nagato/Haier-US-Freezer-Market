// Tab 3: Product Hub — Portfolio Specs, VOC (4,414 Reviews), & Competitor Matrix
import { icon, esc } from "../icons.js";
import { usd, qty, quoteList, byWeek, priceOf } from "../analytics.js";

export function renderProducts(state, store) {
  const prodData = store.products || { models: [], competitorSpecs: [], competitorBenchmarks: [] };
  const sub = state.productSub || "gallery";
  const brandFilter = state.productBrand || "";
  const models = prodData.models.filter((p) => !brandFilter || p.brand === brandFilter);
  const wkQuotes = quoteList(byWeek(store.rows, state.week));

  const totalReviews = prodData.models.reduce((a, p) => a + (p.voc?.totalReviews || 0), 0);
  const weightedRating =
    totalReviews > 0
      ? prodData.models.reduce((a, p) => a + (p.voc?.rating || 0) * (p.voc?.totalReviews || 0), 0) / totalReviews
      : 0;

  return `
    <!-- Sub-Navigation Bar -->
    <div class="row between wrap">
      <div class="segmented">
        <button class="${sub === "gallery" ? "on" : ""}" data-prod-sub="gallery">10 款核心产品卡片</button>
        <button class="${sub === "specs" ? "on" : ""}" data-prod-sub="specs">全规格参数对阵表</button>
        <button class="${sub === "voc" ? "on" : ""}" data-prod-sub="voc">用户之声 VOC (${qty(totalReviews)} 评)</button>
        <button class="${sub === "competitors" ? "on" : ""}" data-prod-sub="competitors">竞品对阵 (${prodData.competitorBenchmarks.length})</button>
      </div>
      <div class="row tight">
        <select class="select-inline" data-prod-brand aria-label="筛选品牌">
          <option value="">全部品牌 (${prodData.models.length} 款)</option>
          <option value="GE" ${brandFilter === "GE" ? "selected" : ""}>GE (5 款)</option>
          <option value="Hotpoint" ${brandFilter === "Hotpoint" ? "selected" : ""}>Hotpoint (5 款)</option>
        </select>
        <span class="badge good">${icon("star", 12)} 综合口碑 ${weightedRating.toFixed(2)} / 5.0</span>
      </div>
    </div>

    ${sub === "gallery" ? renderProductGallery(models, wkQuotes, store) : ""}
    ${sub === "specs" ? renderSpecMatrix(models) : ""}
    ${sub === "voc" ? renderVocSection(models) : ""}
    ${sub === "competitors" ? renderCompetitorSection(prodData, state) : ""}
  `;
}

function renderProductGallery(models, wkQuotes, store) {
  return `
    <section class="product-grid">
      ${models
        .map((p) => {
          const qs = wkQuotes.filter((r) => r.model === p.model && r.channel !== "GE 官网");
          const prices = qs.map((r) => priceOf(r)).filter((x) => x != null);
          const minP = prices.length ? Math.min(...prices) : null;
          const maxP = prices.length ? Math.max(...prices) : null;
          const personalNote = store.getProductNote(p.model);
          const isES = (p.specs?.energyStar || "").includes("是");
          const isConv = (p.specs?.convertible || "").includes("是");

          return `
            <article class="product-card">
              <div class="product-media">
                <span class="product-brand-pill ${p.brand === "Hotpoint" ? "hp" : ""}">${esc(p.brand)} · ${p.capacityCuFt} ft³</span>
                ${
                  p.voc?.rating
                    ? `<span class="product-rating-pill">${icon("star", 12)} ${p.voc.rating.toFixed(2)} (${qty(p.voc.totalReviews)})</span>`
                    : ""
                }
                <img loading="lazy" src="./${esc(p.image)}" alt="${esc(p.model)}" />
              </div>
              <div class="product-info">
                <div class="product-title-line">
                  <h3>${esc(p.model)}</h3>
                  <span class="text-sm text-muted">${esc(p.capacityTier)}</span>
                </div>
                <div class="product-price-line">
                  <b>${minP != null ? (maxP > minP ? `${usd(minP)} – ${usd(maxP)}` : usd(minP)) : `MSRP ${usd(p.msrp)}`}</b>
                  ${minP != null && p.msrp ? `<small class="text-muted">MSRP ${usd(p.msrp)}</small>` : ""}
                </div>
                <div class="spec-tags">
                  ${isES ? `<span class="spec-tag es">ENERGY STAR${p.specs.annualKwh ? " · " + p.specs.annualKwh + " kWh" : ""}</span>` : ""}
                  ${isConv ? `<span class="spec-tag conv">冷藏/冷冻切换</span>` : `<span class="spec-tag">车库适用 0–110°F</span>`}
                  ${p.specs?.baskets ? `<span class="spec-tag">${esc(p.specs.baskets)} 篮</span>` : ""}
                  ${p.specs?.doorLock === "是" ? `<span class="spec-tag">带门锁</span>` : ""}
                  ${p.specs?.powerOutageHold ? `<span class="spec-tag">断电保温 ${esc(p.specs.powerOutageHold)}</span>` : ""}
                </div>
                <p class="text-sm text-muted" style="line-height:1.5">${esc(p.sellingPoints)}</p>
                <div class="voc-mini">
                  <strong>核心痛点 / 跟进：</strong>${esc(p.voc?.painPoints || "暂无")}<br />
                  <small class="text-muted">2025 订单 ${qty(p.orderTotals?.["2025"])} 台 · 2026 台账 ${qty(p.orderTotals?.["2026"])} 台</small>
                </div>
                ${
                  personalNote
                    ? `<div class="alert-box info" style="padding:7px 10px;font-size:12px"><b>个人备注：</b>${esc(personalNote)}</div>`
                    : ""
                }
                <div class="row between" style="margin-top:auto;padding-top:6px">
                  <button class="btn sm soft" data-goto-model-trend="${esc(p.model)}">${icon("trend", 14)} 价格趋势</button>
                  <button class="btn sm" data-edit-product-note="${esc(p.model)}">${icon("edit", 14)} ${personalNote ? "改备注" : "个人备注"}</button>
                </div>
              </div>
            </article>`;
        })
        .join("")}
    </section>
  `;
}

function renderSpecMatrix(models) {
  const fields = [
    ["品牌", (p) => p.brand],
    ["容积 (cu.ft.)", (p) => `${p.capacityCuFt} ft³`],
    ["厂商 MSRP", (p) => usd(p.msrp)],
    ["外形尺寸 (W×D×H)", (p) => p.specs?.dimensions || "—"],
    ["ENERGY STAR", (p) => p.specs?.energyStar || "—"],
    ["年耗电量 (kWh)", (p) => p.specs?.annualKwh || "—"],
    ["冷藏/冷冻切换", (p) => p.specs?.convertible || "—"],
    ["车库适用", (p) => p.specs?.garageReady || "—"],
    ["内灯", (p) => p.specs?.interiorLight || "—"],
    ["食品篮数", (p) => p.specs?.baskets || "—"],
    ["温度报警", (p) => p.specs?.tempAlarm || "—"],
    ["门锁", (p) => p.specs?.doorLock || "—"],
    ["温控方式", (p) => p.specs?.tempControl || "—"],
    ["内胆材质", (p) => p.specs?.liner || "—"],
    ["断电保温", (p) => p.specs?.powerOutageHold || "—"],
    ["保修政策", (p) => p.specs?.warranty || "—"],
    ["在售主力渠道", (p) => (p.channels || []).join(" / ")],
  ];

  return `
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>10 款型号公开规格参数全景对阵</h2>
          <small>数据来源：GE Appliances 官方规格页与三大渠道核对</small>
        </div>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th style="position:sticky;left:0;z-index:2;background:var(--bg-surface-2)">参数维度</th>
              ${models.map((p) => `<th><b>${esc(p.model)}</b><br><small>${esc(p.brand)} · ${p.capacityCuFt}ft³</small></th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${fields
              .map(
                ([label, fn]) => `
              <tr>
                <td style="position:sticky;left:0;background:var(--bg-surface);font-weight:650;white-space:nowrap">${esc(label)}</td>
                ${models.map((p) => `<td style="min-width:128px">${esc(fn(p))}</td>`).join("")}
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderVocSection(models) {
  return `
    <section class="grid-2">
      ${models
        .map((p) => {
          const v = p.voc || {};
          const dist = v.starDistribution || [];
          const total = v.totalReviews || 1;
          const lowRate = (((v.lowStarCount || 0) / total) * 100).toFixed(1);
          return `
            <div class="panel">
              <div class="panel-head">
                <div class="panel-head-title">
                  <h2>${esc(p.model)}</h2>
                  <span class="badge brand">${esc(p.brand)} · ${p.capacityCuFt} ft³</span>
                </div>
                <div class="row tight">
                  <span class="badge good">${icon("star", 12)} ${v.rating?.toFixed(2) || "—"}</span>
                  <span class="badge ${Number(lowRate) > 9 ? "danger" : "neutral"}">低星 ${v.lowStarCount || 0} (${lowRate}%)</span>
                </div>
              </div>
              <div class="panel-body col">
                <div class="text-sm text-muted">去重评论 <b>${qty(v.totalReviews)}</b> 条 · 样本来源：${esc(v.sampleChannels || "—")} · 采集日 ${esc(v.date || "—")}</div>
                ${
                  dist.length === 5
                    ? `<div class="col" style="gap:5px">
                        ${[5, 4, 3, 2, 1]
                          .map((star) => {
                            const cnt = dist[star - 1] || 0;
                            const pct = ((cnt / total) * 100).toFixed(1);
                            const color = star >= 4 ? "#10b981" : star === 3 ? "#f59e0b" : "#ef4444";
                            return `
                              <div class="row tight text-sm">
                                <span style="width:32px;font-weight:600">${star}★</span>
                                <div class="bar-track" style="flex:1"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
                                <span style="width:68px;text-align:right;color:var(--ink-muted)">${cnt} (${pct}%)</span>
                              </div>`;
                          })
                          .join("")}
                      </div>`
                    : ""
                }
                <div class="info-block">
                  <strong>核心购买动机（高星高频）</strong>
                  <p>${esc(v.buyingDrivers || "—")}</p>
                </div>
                <div class="info-block">
                  <strong>主要痛点与改进建议</strong>
                  <p>${esc(v.painPoints || "—")}</p>
                  <p style="color:var(--brand);font-weight:600;margin-top:4px">跟进动作：${esc(v.actionFocus || "—")}</p>
                </div>
                ${
                  v.featureMentions?.length
                    ? `<div>
                        <small class="text-muted" style="font-weight:650;display:block;margin-bottom:6px">高频提及功能维度（总提及 / 低星提及）</small>
                        <div class="spec-tags">
                          ${v.featureMentions
                            .slice(0, 8)
                            .map(
                              (fm) =>
                                `<span class="spec-tag ${fm.lowStar >= 10 ? "es" : ""}" style="${
                                  fm.lowStar >= 10 ? "background:var(--danger-bg);color:var(--danger-ink)" : ""
                                }">${esc(fm.feature)} ${fm.mentions} / 低星${fm.lowStar}</span>`
                            )
                            .join("")}
                        </div>
                      </div>`
                    : ""
                }
              </div>
            </div>`;
        })
        .join("")}
    </section>
  `;
}

function renderCompetitorSection(prodData, state) {
  const q = (state.compQuery || "").toLowerCase().trim();
  const rows = (prodData.competitorBenchmarks || []).filter(
    (c) =>
      !q ||
      [c.ownModel, c.competitorBrand, c.competitorModel, c.channel, c.conclusion].join(" ").toLowerCase().includes(q)
  );
  return `
    <section class="panel">
      <div class="panel-head">
        <div class="panel-head-title">
          <h2>美国市场竞品价格与配置对阵表</h2>
          <span class="badge neutral">${rows.length} 组对标</span>
        </div>
        <label class="search-box">
          ${icon("search", 15)}
          <input type="text" placeholder="搜索品牌、型号、渠道…" value="${esc(state.compQuery || "")}" data-comp-q />
        </label>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>我方对标型号</th>
              <th>竞品品牌与型号</th>
              <th>渠道</th>
              <th>容积</th>
              <th>竞品现价</th>
              <th>我方同期价</th>
              <th>价差定位</th>
              <th>核心配置对比结论</th>
              <th>链接</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((c) => {
                const gap = c.ownPrice != null && c.competitorPrice != null ? +(c.ownPrice - c.competitorPrice).toFixed(2) : null;
                return `
                  <tr>
                    <td><b>${esc(c.ownModel)}</b></td>
                    <td><b>${esc(c.competitorBrand)}</b> ${esc(c.competitorModel)}</td>
                    <td>${esc(c.channel)}</td>
                    <td>${c.capacityCuFt ? c.capacityCuFt + " ft³" : "—"}</td>
                    <td><b>${usd(c.competitorPrice)}</b>${c.competitorOriginal && c.competitorOriginal > c.competitorPrice ? ` <del class="text-muted">${usd(c.competitorOriginal)}</del>` : ""}</td>
                    <td><b>${usd(c.ownPrice)}</b></td>
                    <td>${
                      gap != null
                        ? `<span class="badge ${gap <= 0 ? "good" : "warn"}">${gap <= 0 ? "我方低 " + usd(Math.abs(gap)) : "我方高 " + usd(gap)}</span>`
                        : "—"
                    }</td>
                    <td style="max-width:340px;font-size:12px;color:var(--ink-secondary)">${esc(c.conclusion || c.highlights)}</td>
                    <td>${
                      c.link
                        ? `<a class="link-btn" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${icon("extLink", 14)}</a>`
                        : "—"
                    }</td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}
