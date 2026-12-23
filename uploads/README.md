# uploads/ — 自动解析上传目录

将您修改或新增的 `.xlsx`、`.csv` 或 `.json` 文件直接上传到此目录（可在 GitHub 网页端点击 **Add file → Upload files**）：

1. 支持从网站导出的标准 Excel 工作簿（含 `监测记录` 表）或标准 CSV 模板。
2. 推送至 `main` 分支后，GitHub Actions（`Deploy Public Site & Auto-Ingest Uploads`）会自动调用 `scripts/ingest_uploads.py` 解析并合并至 `data/records.json`。
3. 处理完成后，原文件会自动归档到 `uploads/processed/`，公开网页在约 1 分钟内自动更新。

> **安全提醒**：由于本仓库为公开仓库，请勿在此目录上传包含内部工厂成本、FOB 底价或员工个人联系方式的工作簿（此类文件可仅在网页前端本地上传，数据仅保存在您本机浏览器中）。
