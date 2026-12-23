// Core business logic, weekly diff engine, operational advice, and validation
// Strictly preserves domain methodology (MSRP isolation, ZIP awareness, verified-only quote math).

export const MODELS = [
  "FCM9SRWW",
  "FCM11SRWW",
  "FCM16SLWW",
  "FCM16DLWW",
  "FCM22DLWW",
  "HCM9QWWW",
  "HCM9CWCD",
  "HCM16QWWW",
  "HCM18QWWW",
  "HCM22QWWW",
];

export const MODEL_LIST = [...MODELS, "全型号"];

export const CAPACITIES = {
  FCM9SRWW: 8.8,
  FCM11SRWW: 10.7,
  FCM16SLWW: 15.7,
  FCM16DLWW: 15.7,
  FCM22DLWW: 21.7,
  HCM9QWWW: 8.8,
  HCM9CWCD: 8.8,
  HCM16QWWW: 15.7,
  HCM18QWWW: 17.9,
  HCM22QWWW: 21.7,
};

export const capacityOf = (m) => CAPACITIES[m] ?? 0;
export const brandOf = (m) => (m?.startsWith("FCM") ? "GE" : m?.startsWith("HCM") ? "Hotpoint" : "");

export const CHANNELS = ["Lowe’s", "Home Depot", "Best Buy", "GE 官网", "Walmart", "Costco"];
export const MARKET_CHANNELS = CHANNELS.slice(0, 4);
export const CHANNEL_LIST = [...CHANNELS, "未分渠道"];

export const CHANNEL_META = {
  "Lowe’s": { color: "#004990", logo: "./assets/logos/lowes.svg", short: "Lowe’s" },
  "Home Depot": { color: "#f96302", logo: "./assets/logos/home-depot.svg", short: "Home Depot" },
  "Best Buy": { color: "#0046be", logo: "./assets/logos/best-buy.svg", short: "Best Buy" },
  "GE 官网": { color: "#4f46e5", logo: "./assets/logos/ge.svg", short: "GE 官网" },
  Walmart: { color: "#0071dc", logo: "", short: "Walmart" },
  Costco: { color: "#e31837", logo: "", short: "Costco" },
  未分渠道: { color: "#64748b", logo: "", short: "未分渠道" },
};

export const TYPES = [
  "价格监测",
  "促销活动",
  "渠道策略",
  "季节性需求",
  "销售表现",
  "库存与订单",
  "月度订单",
];

export const STATES = ["已证实", "推测", "待核实"];

export const COLUMNS = {
  id: "记录ID",
  date: "信息截至日期",
  model: "型号",
  channel: "渠道",
  type: "信息类型",
  title: "摘要",
  status: "核实状态",
  original: "原价",
  sale: "折扣价",
  current: "单机标价",
  msrp: "建议零售价",
  location: "地区或邮编",
  promotion: "优惠说明",
  start: "活动开始",
  end: "活动结束",
  units: "周销量",
  stock: "期末库存",
  orders: "订单量",
  month: "订单月份",
  source: "来源说明",
  link: "来源链接",
  impact: "影响判断",
  action: "建议行动",
};

export const NUM_COLS = ["original", "sale", "current", "msrp", "units", "stock", "orders"];

export function dateOK(s) {
  return (
    typeof s === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}

export const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
export const day = (s, n = 0) => new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10);
export const monday = (s) => day(s, -((new Date(s).getUTCDay() + 6) % 7));
export const weekLabel = (s) => {
  const m = monday(s);
  const y = day(m, 3).slice(0, 4);
  const w = 1 + Math.round((Date.parse(m) - Date.parse(monday(y + "-01-04"))) / 604800000);
  return `${y} W${String(w).padStart(2, "0")}`;
};
export const shortDay = (s) => (s ? s.slice(5).replace("-", "/") : "");
export const monthDay = (s) => (s ? `${+s.slice(5, 7)} 月 ${+s.slice(8)} 日` : "");

export const priceOf = (r) => (r?.sale != null ? r.sale : r?.current);
export const pctOf = (r) => (r?.original && r.sale != null ? ((r.original - r.sale) * 100) / r.original : 0);
export const isOffer = (e) =>
  e.type === "促销活动" || !!e.promotion || e.sale != null || !!e.start || !!e.end;
export const verified = (r) => r?.status === "已证实";
export const usd = (n) =>
  n == null
    ? "—"
    : "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const qty = (n) => (n == null ? "—" : Number(n).toLocaleString("en-US"));

export function normalizeChannel(ch) {
  const s = String(ch || "").trim();
  if (/^lowe['’`]?s$/i.test(s)) return "Lowe’s";
  if (/^(home\s*depot|thd)$/i.test(s)) return "Home Depot";
  if (/^(best\s*buy|bb)$/i.test(s)) return "Best Buy";
  if (/^(ge\s*官网|ge官方|ge\s*appliances|ge)$/i.test(s)) return "GE 官网";
  if (/^walmart$/i.test(s)) return "Walmart";
  if (/^costco$/i.test(s)) return "Costco";
  return s || "未分渠道";
}

export function errorOf(e) {
  if (!e || typeof e !== "object" || !e.id || !/^[\w.-]{1,100}$/.test(e.id)) return "记录 ID 无效";
  if (!MODEL_LIST.includes(e.model)) return "请选择监测型号（或全型号）";
  if (!CHANNEL_LIST.includes(e.channel)) return "请选择有效渠道";
  if (!TYPES.includes(e.type)) return "信息类型无效";
  if (!STATES.includes(e.status)) return "请标注核实状态";
  if (!e.title?.trim() || !e.source?.trim()) return "请填写摘要和来源说明";
  if (!dateOK(e.date)) return "请填写有效的截至日期 (YYYY-MM-DD)";
  if ((e.start && !dateOK(e.start)) || (e.end && !dateOK(e.end)) || (e.start && e.end && e.start > e.end))
    return "请检查活动开始和结束日期";
  if (e.month && !dateOK(e.month + "-01")) return "订单月份格式应为 YYYY-MM";
  if (e.type === "月度订单" && (!e.month || e.orders == null || e.model === "全型号"))
    return "月度订单需要具体型号、月份和台数";
  if (e.link) {
    try {
      const u = new URL(e.link);
      if (!["https:", "http:"].includes(u.protocol) || !u.hostname) throw 0;
    } catch {
      return "来源链接需要使用 http 或 https";
    }
  }
  for (const [k, v] of Object.entries(e)) {
    if (!Object.hasOwn(COLUMNS, k)) continue;
    if (NUM_COLS.includes(k)) {
      if (v == null) continue;
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e9) return `${COLUMNS[k]} 需为非负有效数字`;
      if (["stock", "units", "orders"].includes(k)) {
        if (!Number.isInteger(v)) return `${COLUMNS[k]} 应为整数`;
      } else if (v === 0 || Math.abs(v * 100 - Math.round(v * 100)) > 0.0001) {
        return `${COLUMNS[k]} 应大于零，最多保留两位小数`;
      }
    }
  }
  if (e.original != null && e.sale != null && e.sale > e.original) return "折扣价不能高于原价";
  if (e.sale != null && e.current != null) return "折扣价和单机标价请择一填写";
  if (e.model === "全型号" && priceOf(e) != null) return "单品报价请选择具体型号";
  if (e.type === "价格监测" && verified(e) && !priceOf(e) && !e.msrp && !e.original)
    return "已证实的价格监测记录请至少填写一项价格";
  return "";
}

export function sorted(rows) {
  return [...rows]
    .reverse()
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.month || "").localeCompare(a.month || ""));
}

export function byWeek(rows, weekDate) {
  const start = monday(weekDate);
  const end = day(start, 6);
  return rows.filter((r) => r.type !== "月度订单" && r.date >= start && r.date <= end);
}

export function newest(rows, keyFn = (r) => r.model + "@" + r.channel) {
  const map = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    const old = map.get(k);
    if (!old || r.date >= old.date) map.set(k, r);
  }
  return [...map.values()];
}

export const quoteList = (rows) => newest(rows.filter((r) => verified(r) && priceOf(r) != null));
export const samePair = (e, m, c) => e.model === m && e.channel === c;
export const activeChannels = (rows) => CHANNELS.filter((c, i) => i < 4 || rows.some((e) => e.channel === c));

export function isType(r, t) {
  return (
    !t ||
    r.type === t ||
    (t === "价格监测" && priceOf(r) != null) ||
    (t === "促销活动" && isOffer(r)) ||
    (t === "销售表现" && r.units != null) ||
    (t === "库存与订单" && (r.stock != null || r.orders != null))
  );
}

export function filterRows(rows, f) {
  const q = (f.query || "").toLowerCase().trim();
  return rows.filter(
    (r) =>
      (!f.model || f.model === r.model) &&
      (!f.channel || f.channel === r.channel) &&
      isType(r, f.type) &&
      (!f.status || f.status === r.status) &&
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to) &&
      (!q ||
        [r.id, r.model, r.channel, r.title, r.source, r.promotion, r.location, r.month, r.impact, r.action]
          .join(" ")
          .toLowerCase()
          .includes(q))
  );
}

export function moneyChange(n) {
  return n === 0 ? "持平" : (n > 0 ? "+" : "−") + usd(Math.abs(n));
}

function byPair(rows) {
  const res = new Map();
  for (const r of rows) {
    if (
      !MODELS.includes(r.model) ||
      !MARKET_CHANNELS.includes(r.channel) ||
      !(priceOf(r) != null || r.msrp != null || r.type === "价格监测" || isOffer(r))
    )
      continue;
    const k = r.model + "@" + r.channel;
    const was = res.get(k);
    const score = (v) => (!verified(v) ? 0 : priceOf(v) != null ? 3 : v.msrp != null ? 2 : 1);
    if (!was || score(r) > score(was) || (score(r) === score(was) && r.date >= was.date)) res.set(k, r);
  }
  return res;
}

function promoText(r, old) {
  if (!verified(r)) return "待核实";
  const until = r.end ? " · 至 " + shortDay(r.end) : "";
  if (!old || !verified(old))
    return (isOffer(r) ? (r.sale != null ? "本周有折扣" : "本周有活动") : "—") + until;
  const changes = [];
  if (pctOf(r) > 0 && pctOf(old) > 0) {
    const gap = +(pctOf(r) - pctOf(old)).toFixed(2);
    changes.push(gap === 0 ? "折扣幅度持平" : (gap > 0 ? "折扣扩大 " : "折扣收窄 ") + Math.abs(gap) + "pp");
  } else if (r.sale != null && old.sale == null) changes.push("本周新增折扣价");
  else if (old.sale != null && r.sale == null) changes.push("本周未核到折扣价");
  if (r.promotion && r.promotion !== old.promotion) changes.push("优惠说明更新");
  if (old.end && r.end && r.end !== old.end) changes.push(`截止日 ${shortDay(old.end)} → ${shortDay(r.end)}`);
  else if (r.end && !old.end) changes.push("新增截止日 " + shortDay(r.end));
  if (!changes.length && isOffer(old) && !isOffer(r)) changes.push("本周未核到活动");
  if (!changes.length && isOffer(r)) changes.push("本周延续活动");
  return changes.length ? changes.join("，") + (r.end === old.end ? until : "") : "—";
}

export function weeklyDiff(rows, week) {
  const now = byPair(byWeek(rows, week));
  const before = byPair(byWeek(rows, day(week, -7)));
  const items = Array.from(now, ([key, r]) => {
    const prior = before.get(key);
    const current = verified(r) ? priceOf(r) : undefined;
    const previous = prior && verified(prior) ? priceOf(prior) : undefined;
    const delta = current != null && previous != null ? Math.round((current - previous) * 100) / 100 : undefined;
    const sameArea = delta != null && !!r.location?.trim() && r.location.trim() === prior?.location?.trim();
    const change = delta == null ? undefined : (100 * delta) / previous;
    const msrpDelta =
      verified(r) && r.msrp != null && prior && verified(prior) && prior.msrp != null
        ? +(r.msrp - prior.msrp).toFixed(2)
        : undefined;
    const kind = !verified(r)
      ? "待核实"
      : current == null
        ? r.msrp != null
          ? "建议价"
          : "仅活动"
        : delta == null
          ? "缺上周报价"
          : sameArea
            ? "同地区"
            : "地区待核";
    const promo = promoText(r, prior);
    return { r, prior, current, previous, delta, change, sameArea, kind, promo, msrpDelta };
  });

  const paired = items.filter((x) => x.delta != null);
  const up = paired.filter((x) => x.delta > 0);
  const down = paired.filter((x) => x.delta < 0);
  const flat = paired.length - up.length - down.length;

  const counts = {
    total: items.length,
    verified: items.filter((x) => x.current != null).length,
    msrp: items.filter((x) => x.kind === "建议价").length,
    offerOnly: items.filter((x) => x.kind === "仅活动").length,
    pending: items.filter((x) => x.kind === "待核实").length,
    pairs: paired.length,
    up: up.length,
    down: down.length,
    flat,
    regionConfirmed: paired.filter((x) => x.sameArea).length,
  };

  const summary = paired.length
    ? `${paired.length} 组连续两周有实售报价：${up.length} 组上涨、${down.length} 组下跌、${flat} 组持平。` +
      (counts.regionConfirmed < paired.length
        ? `${paired.length - counts.regionConfirmed} 组邮编未统一，价差仅作参考。`
        : "全部为同邮编可比报价。")
    : !counts.verified
      ? "本周暂无已核实的实售报价，暂不计算环比。"
      : "上周缺少同款同渠道的已核实报价，暂不计算环比。";

  return { items, counts, summary };
}

export function findings(entries, week, rows) {
  const quotes = quoteList(entries);
  const valid = entries.filter(verified);
  const end = day(week, 6);
  const result = [];

  const due = sorted(
    rows.filter((r) => verified(r) && isOffer(r) && r.end && r.date <= end && r.end >= week && r.end <= day(end, 7))
  ).sort((a, b) => a.end.localeCompare(b.end));

  const prices = MODELS.map((m) =>
    quotes.filter((r) => r.model === m && r.channel !== "GE 官网").sort((a, b) => priceOf(a) - priceOf(b))
  ).filter((rs) => rs.length > 1);

  const hd = prices.filter(
    (rs) =>
      rs[0].channel === "Home Depot" &&
      rs.find((r) => r.channel === "Best Buy") &&
      priceOf(rs[0]) < priceOf(rs.find((r) => r.channel === "Best Buy"))
  );

  if (hd.length) {
    const gaps = hd.map((rs) => +(priceOf(rs.find((r) => r.channel === "Best Buy")) - priceOf(rs[0])).toFixed(2));
    const gap = new Set(gaps).size === 1 ? usd(gaps[0]) : `${usd(Math.min(...gaps))} – ${usd(Math.max(...gaps))}`;
    result.push({
      title: "Home Depot 同款报价领先",
      body: `${hd.length} 款 GE 卧柜页面报价比 Best Buy 低 ${gap}，需按同一邮编 (60601) 复核。`,
      refs: hd.flatMap((rs) => rs.filter((r) => ["Home Depot", "Best Buy"].includes(r.channel))),
      kind: 0,
    });
  } else if (prices.length) {
    const span = (list) => priceOf(list[list.length - 1]) - priceOf(list[0]);
    const rs = prices.sort((a, b) => span(b) - span(a))[0];
    result.push({
      title: `${rs[0].model} 跨渠道价差`,
      body: `${rs[0].channel} 最低报价 ${usd(priceOf(rs[0]))}，同款渠道最大价差 ${usd(span(rs))}。`,
      refs: rs,
      kind: 0,
    });
  }

  if (due.length) {
    const item = due[0];
    result.push({
      title: `${item.channel} 促销${item.end > end ? "即将截止" : "到期提醒"}`,
      body: `${item.model} ${priceOf(item) ? "优惠价 " + usd(priceOf(item)) + "，" : ""}活动截至 ${monthDay(item.end)}。`,
      refs: due,
      kind: 1,
    });
  } else {
    const cut = [...quotes].sort((a, b) => pctOf(b) - pctOf(a))[0];
    if (pctOf(cut) > 0) {
      result.push({
        title: `${cut.channel} 单品最高直降`,
        body: `${cut.model} 直降 ${usd(cut.original - cut.sale)}，降幅达 ${pctOf(cut).toFixed(1)}%。`,
        refs: [cut],
        kind: 1,
      });
    }
  }

  const signals = sorted(valid.filter((r) => r.type === "渠道策略")).sort(
    (a, b) => Number(!a.location) - Number(!b.location) || Number(!a.impact) - Number(!b.impact)
  );
  if (signals[0]) {
    const s = signals[0];
    result.push({
      title: `${s.channel}${s.location ? " 配送与履约动态" : " 渠道策略动态"}`,
      body: `${s.model !== "全型号" && !s.title.includes(s.model) ? s.model + " · " : ""}${s.title}`,
      refs: signals,
      kind: 2,
    });
  }

  const comp = weeklyDiff(rows, week);
  const moved = comp.items
    .filter((x) => x.delta != null && x.delta !== 0)
    .sort((a, b) => Number(b.sameArea) - Number(a.sameArea) || Math.abs(b.change) - Math.abs(a.change))[0];
  if (moved && moved.prior) {
    result.unshift({
      title: `${moved.r.channel} 周度价格变动${moved.sameArea ? "" : " · 地区待核"}`,
      body: `${moved.r.model} 较上周页面价${moved.delta > 0 ? "上涨 " : "下降 "}${usd(Math.abs(moved.delta))} (${moved.change > 0 ? "+" : ""}${moved.change.toFixed(1)}%)。`,
      refs: [moved.r, moved.prior],
      kind: 0,
    });
  }

  const sales = sorted(valid.filter((r) => r.units != null));
  if (sales.length) {
    result.push({
      title: "终端销售表现",
      body: `${sales[0].channel} ${sales[0].model} 本周销量 ${qty(sales[0].units)} 台。`,
      refs: sales,
      kind: 2,
    });
  }

  const extras = sorted(
    entries.filter((r) => (r.impact || r.action || r.type === "季节性需求" || r.type === "库存与订单"))
  );
  for (const item of extras) {
    if (!result.some((f) => f.refs.includes(item))) {
      result.push({ kind: 3, title: `${item.type} · ${item.status}`, body: item.title, refs: [item] });
    }
  }
  if (!result.length && entries.length) {
    result.push({
      title: "本周监测概况",
      body: `共收录 ${entries.length} 条记录，其中已证实有效报价 ${quotes.length} 条。`,
      refs: entries,
      kind: 0,
    });
  }
  return result;
}

export function advice(rows, week) {
  const { items, counts } = weeklyDiff(rows, week);
  const retail = items.filter((x) => x.r.channel !== "GE 官网" && x.delta != null);
  const moves = retail
    .filter((x) => x.delta !== 0)
    .sort((a, b) => Number(b.sameArea) - Number(a.sameArea) || Math.abs(b.change) - Math.abs(a.change));
  const main = moves[0];
  const end = day(week, 6);

  const current = rows.filter((r) => r.date >= week && r.date <= end && !r.month);
  const stockRow = sorted(current.filter((r) => verified(r) && r.units != null && r.stock != null)).find(
    (r) => r.units > 0
  );
  const expiring = newest(
    rows.filter((r) => verified(r) && r.channel !== "GE 官网" && r.end && r.date <= end && r.end >= week && r.end <= day(week, 13)),
    (r) => r.channel + r.model + r.end
  ).sort((a, b) => a.end.localeCompare(b.end))[0];
  const topPromo = quoteList(current)
    .filter((r) => r.channel !== "GE 官网")
    .sort((a, b) => pctOf(b) - pctOf(a))[0];

  let order = "尚无已证实的同店周销量。建议暂沿用原订单基线，补录终端动销与缺货时长后再校准增量。";
  let stock = "暂无法估算库存可售周数（WOS）。请在经营分析中补充同型号周销量与期末库存以评估去化节奏。";
  let pace = "核对工厂交期与在途柜量；若高周转机型可售周数低于海运周期，优先分批补足缺口。";
  let pricing = "先按统一邮编（60601）核对含运费与安装费的到手价，排除信用卡及套购优惠后再评估跟价。";

  if (main) {
    const target = `${main.r.channel} ${main.r.model}`;
    if (!main.sameArea) {
      order = `${target} 页面价较上周 ${moneyChange(main.delta)}，但两周地区未统一，建议先同邮编复核再调整订单预测。`;
      stock = `优先核对 ${main.r.model} 两周可售库存与实际动销，跨地区价差不直接代表终端加速去化。`;
    } else if (main.delta < 0) {
      order = `${target} 同邮编较上周降价 ${usd(Math.abs(main.delta))}。若同店销量同步抬升，请单列促销增量避免抬高常规基线。`;
      pricing = `检查 ${target} 促销截止日与竞品价差，优先评估带明确退出日期的短期跟进方案。`;
    } else {
      order = `${target} 同邮编较上周回调 ${usd(main.delta)}，核对是否结束促销，按恢复常规价后的动销校准预测。`;
      stock = `关注 ${main.r.model} 涨价后周销量与库龄变化，防止可售周数被动走高。`;
    }
  } else if (counts.pairs && retail.length) {
    order = `本周 ${retail.length} 组零售渠道实售报价与上周持平。若终端动销与缺货率稳定，建议维持原订单基线。`;
  }

  if (stockRow) {
    stock = `${stockRow.channel} ${stockRow.model} 按当周销量估算，期末库存约可覆盖 ${(stockRow.stock / stockRow.units).toFixed(1)} 周，请与实际补货周期核对。`;
  }
  if (expiring) {
    pace = `${expiring.channel} ${expiring.model} 优惠将于 ${shortDay(expiring.end)} 截止。建议核实在途量，按活动结束后的实际回落斜率分批补货。`;
  }
  if (pctOf(topPromo) > 0 && !main) {
    pricing = `${topPromo.channel} ${topPromo.model} 当前单品降幅 ${pctOf(topPromo).toFixed(1)}%（${usd(topPromo.sale)}）。建议按同邮编核对含配送总价后评估定价弹性。`;
  }

  return [
    { key: "order", icon: "clipboard", title: "订单预测", text: order },
    { key: "stock", icon: "warehouse", title: "库存消化", text: stock },
    { key: "pace", icon: "clock", title: "备货节奏", text: pace },
    { key: "pricing", icon: "percent", title: "定价策略", text: pricing },
  ];
}

export function availableWeeks(rows) {
  return Array.from(
    new Set(
      sorted(rows)
        .filter((r) => r.type !== "月度订单" && dateOK(r.date))
        .map((r) => monday(r.date))
    )
  ).sort((a, b) => b.localeCompare(a));
}
