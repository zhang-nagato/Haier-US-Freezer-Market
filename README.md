# Haier US Freezer Market · 美国卧式冷柜市场周报与价格情报平台

[![Weekly Auto-Update](https://github.com/zhang-nagato/Haier-US-Freezer-Market/actions/workflows/weekly-update.yml/badge.svg)](https://github.com/zhang-nagato/Haier-US-Freezer-Market/actions/workflows/weekly-update.yml)
[![Deploy GitHub Pages](https://github.com/zhang-nagato/Haier-US-Freezer-Market/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/zhang-nagato/Haier-US-Freezer-Market/actions/workflows/deploy-pages.yml)

**公开访问网址（GitHub Pages）：**
https://zhang-nagato.github.io/Haier-US-Freezer-Market/

---

## 核心功能一览

1. **周报总览（Weekly Overview）**
   - 10 款核心型号（GE 5 款 `FCM9/11/16S/16D/22D` + Hotpoint 5 款 `HCM9Q/9C/16/18/22`）× 4 大美国渠道（Lowe’s、Home Depot、Best Buy、GE 官网）实时报价矩阵与最优零售价高亮。
   - 可交互 SVG 渠道对比柱状图 & 多周价格走势折线图（含 MSRP 参考线）。
   - 每周一 40 组自动采价周环比（WoW）差异明细面板、重点变化追踪与库存/备货/定价建议。
2. **产品信息库（Product Hub）**
   - 10 款型号完整公开参数对阵（容积、外形尺寸、ENERGY STAR、年耗电量、冷藏/冷冻切换、断电保温时长、保修政策等）。
   - **4,414 条用户原声 VOC 洞察**（星级分布、核心购买动机、高频痛点与 19 维功能提及风险）。
   - **20+ 款竞品对阵**（Whirlpool、Frigidaire、Midea、Vissani、Insignia 等跨渠道价格与配置对比）。
3. **渠道信息（Channel Intelligence）**
   - Lowe’s、Home Depot、Best Buy、GE 官网全品类冷柜 SKU 覆盖画像、品牌结构柱状图、促销机制（如 Buy More, Save More、邮编门控）及 40 组监控源直达链接。
4. **美国冷柜市场动态（US Market Hub）**
   - 每周一自动抓取的美国冷柜行业快讯、零售商促销动向、DOE/ENERGY STAR 政策更新、容积段格局与 2025 vs 2026 季节性需求脉冲。
5. **促销日历与经营分析（Promotions & Operations）**
   - 促销截止日交互日历、2025 vs 2026 月度订单曲线、周销量与期末可售库存（WOS）跟踪。
6. **Excel 上传与个人修改工作台**
   - **浏览器端即时上传（无需配置）**：点击顶部「上传 Excel」，拖拽任意 `.xlsx` / `.csv` / `.tsv` / `.json` / `.md`（原生支持多工作表识别，包括标准导入模板、《工作台导入包》及《大冷柜产品》工作簿），预览差异后即时合并至个人浏览器视图。
   - **单条增删改复用**：随时编辑、复用为本周记录、添加产品个人备注，支持导出多工作表 `.xlsx`、离线可打印 `.html` 周报、`.csv` 和 `.json` 备份。
   - **同步至公开站（两种方式）**：
     - 在页面点击「个人修改/同步」填入 GitHub PAT 一键提交更新；或
     - 直接在 GitHub 网页端把 `.xlsx` / `.csv` 上传到本仓库的 `uploads/` 目录，GitHub Actions 会自动解析、合并并重新发布网页。

---

## 每周一 09:00 AM 自动更新机制

- **定时规则**：`.github/workflows/weekly-update.yml` 配置 `cron: "0 1 * * 1"`（UTC 周一 01:00 = **北京时间每周一上午 09:00**）。
- **抓取范围**：
  1. `scripts/weekly_scraper.py` 自动巡检 `data/catalog.json` 中的 40 组型号×渠道链接（结合 HTTP JSON-LD + Playwright 无头浏览器 + 可选 Best Buy 官方 API），严格遵守**零造假原则**：页面受限或触发区域邮编门控时留空价格并标记为「待核实」。
  2. 同步刷新 `data/products.json` 公开评分/MSRP、`data/channels.json` 渠道巡检健康度，以及 `data/market.json` 美国冷柜市场行业快讯。
  3. 自动运行 `scripts/validate_data.py` 校验数据完整性和隐私脱敏边界后提交并自动发布 GitHub Pages。
- **可选增强（Best Buy 官方 API）**：如需提高 Best Buy 自动采价命中率，可在仓库 `Settings → Secrets and variables → Actions` 新增 `BESTBUY_API_KEY`。
- **手动即时触发**：可在 GitHub 仓库 `Actions → Weekly Auto-Scrape & Publish → Run workflow` 随时手动运行一次。

---

## 本地预览

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080
```
