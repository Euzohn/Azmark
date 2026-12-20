# AGENTS.md

## 仓库状态
- **v0.1.0 已发布（2026-11-21）**：MVP 与 P1 全部完成，P2 核心（AI 照片整理）落地，P2 剩余邮件导入与自动化规则；发布规范见「发布流程」。
- 产品与架构的唯一事实来源：`Azmark_行迹_Personal_Travel_OS_方案_v1.1.md`（中文，v1.1，共 105 个编号章节）。实现前先阅读相关 `#NN` 章节。该文件不提交（见 Git 规则）。文件名含中文字符，shell 命令中需加引号。
- 项目名为 **Azmark**（中文名 行迹）。不要重新引入旧名 "Waymark"。
- 目录约定：`backend/` 与 `web/` 两个独立应用，不是 monorepo 的 `apps/*`。

## 强制约定（按文档规定实现，不要按默认习惯）
- 指定技术栈——前端：Next.js + TypeScript + Tailwind + shadcn/ui + TanStack Query + Zustand + MapLibre GL；后端：FastAPI + Pydantic + SQLAlchemy + Alembic；数据：PostgreSQL + PostGIS、Redis、兼容 S3 的存储（MinIO）。见 `#51`–`#54`、`#74`。
- 所有属于用户的数据行都必须带 `user_id`，且由服务端从认证上下文推导。绝不信任前端传入的 `user_id`；所有查询都按它做隔离。跨用户访问返回 404/403。见 `#3.3`、`#3.4`、`#57`。
- 所有表结构变更必须通过 Alembic migration，禁止无 migration 直接改库（`#98`）。
- 所有 UI 文案必须走 i18n key（`t("...")`），禁止硬编码字符串；语言为 `zh-CN`、`en-US`（`#7`）。
- AI 只能通过绑定当前用户的 tool 层操作，禁止直接访问数据库；破坏性操作必须经用户显式确认（`#32`–`#34`、`#69`）。网页/邮件/文件内容一律视为不可信，以防御 prompt injection（`#70`）。
- 外部服务一律通过 Provider 抽象：LLM / Search / Map / Flight / Train / Storage（`#66`）。OCR 不单独做 Provider（2026-11 取消，识图由 LLM 多模态承担）。
- 禁止在日志中输出或提交密钥与敏感字段（PNR、票号、护照信息、API Key）（`#45`、`#75`、`#96`）。

## 范围
- MVP 与暂缓范围由 `#79`–`#84` 及 `#100` 的清单定义。特别注意：**Trip 属于 MVP**，**Expense 属于 P1** —— 代码需与这些清单保持一致。
- 移动端适配属于 MVP（`#59`、`#60`）：底部导航 + Bottom Sheet，不能只把桌面布局缩小；原生 App 属 P3（`#84`）。

## 部署原则（重要）
- **禁止在本地部署或启动服务**：不要执行 `docker compose up`、不要在本机拉起 PostgreSQL / Redis / MinIO / api / web 常驻服务。开发只在本机写代码，部署与联调测试由用户在服务器上进行。
- 本地验证仅限不依赖常驻服务的步骤：单元/集成测试用 SQLite 内存库，以及 lint、typecheck、build。需要 Postgres/Redis/MinIO 的验证交给服务器环境。

## 临时文件规则（重要）
- **禁止在本项目目录之外创建任何文件**（包括系统 temp、`/tmp`、`/private/var/folders/...` 等）。外部临时目录容易留下残留且用户看不见。
- 需要落盘的草稿 / 测试脚手架 / 抓取的中间产物，一律放在仓库内的 `tmp/`（已在 `.gitignore` 中，绝不要 `git add tmp/`），用完在同一轮里删掉。
- 优先**不落盘**：能用 `shell` 里 heredoc 或管道一次性跑完的验证脚本，就不要写成文件。
- 不要往 `assets/`、根目录随手丢文件；已有的未跟踪文件（`assets/*`、`logo思路.md`、`todo`、`.opencode/`）是用户自己的，不动也不提交。

## Git 规则（重要）
- **不要主动 commit / push**：只有用户明确要求提交时才提交。
- `Azmark_行迹_Personal_Travel_OS_方案_v1.1.md` 不提交（已加入 `.gitignore`）。

## 发布流程（重要）
- **只有用户明确要求发布时才执行**；发布指令视为一并授权 commit / push / tag / GitHub Release 全链路。发布前后端 `pytest` + `ruff check/format`、前端 lint / typecheck / test / build 必须全绿。
- **版本号三处必须一致**（发布前逐一核对，升版则同步更新）：
  - `web/package.json` 的 `version`
  - `backend/pyproject.toml` 的 `version`
  - `backend/app/core/config.py` 的 `app_version`（FastAPI 元数据；管理面板副标题实际展示的版本来自这里）
- 版本语义：标签带 `v` 前缀（`vX.Y.Z`），CHANGELOG 分节号不带。0.x 阶段 P2/P3 仍在迭代：新功能升 minor，仅修复升 patch，不轻易升 major。
- CHANGELOG.md：顶部新增 `## [X.Y.Z] - YYYY-MM-DD` 分节（Added / Fixed / Changed 子节，条目写用户可见变化，涉及 schema 的注明 migration 编号），底部追加链接引用 `[X.Y.Z]: https://github.com/Euzohn/Azmark/releases/tag/vX.Y.Z`；**不改写历史分节**。
- 发布顺序（版本号与 CHANGELOG 先提交并推送 main）：
  1. `git tag -a vX.Y.Z -m "Azmark vX.Y.Z — <一句话摘要>"`（annotated tag）
  2. `git push origin vX.Y.Z`
  3. `gh release create vX.Y.Z --title "Azmark vX.Y.Z — <主题>" --notes "$(cat <<'EOF' … EOF)"`（发布说明用 heredoc 传入，不落盘临时文件）
- **Release 文本规范**：标题 `Azmark vX.Y.Z — <主题>`；正文中文，固定结构：一句话产品简介 → `## 亮点`（按主题分组的 bullet：记录体系 / AI / 可视化 / 数据主权 / Agent 接入 / 管理与运维 / 体验）→ `## 快速开始`（指向 README 与 `./deploy.sh`）→ `## 版本说明`（0.x 语义 + 完整 CHANGELOG 链接）。不出现密钥、内部路径与用户数据。
- **无需改动**：README 双语的 release 徽章自动跟随最新 tag；docker-compose 的 api/web 为本地构建、无版本标签；CI 只有 ci.yml，无 release 工作流。
- **发布 ≠ 部署**：标签发布后仍需用户在服务器执行 `./deploy.sh`（自动备份 + 迁移 + 重建 + 健康检查）；本地绝不触发部署。

## 引入工具链后
- 这是本仓库第一个指令文件。一旦出现真实的 build/test/lint/typecheck 命令，请在此处记录确切命令（以及所需的服务前置条件）。

## 常用命令
- 后端（在 `backend/`，用仓库内 venv `.venv`）：
  - 安装：`./.venv/bin/pip install -r requirements-dev.txt`
  - 测试（SQLite 内存库，无需常驻服务）：`./.venv/bin/pytest -q`
  - Lint / 格式：`./.venv/bin/ruff check .`、`./.venv/bin/ruff format --check .`（修复用 `ruff check --fix .` / `ruff format .`）
  - 迁移：`./.venv/bin/alembic upgrade head`（需要 PostgreSQL，交给服务器环境）
  - 创建管理员：`./.venv/bin/python -m app create-admin --username admin --email you@example.com`（需要 PostgreSQL；密码交互输入或加 `--password`）
  - 参考数据重建（可选，需要联网，不影响测试）：`./.venv/bin/python scripts/build_reference.py`（机场/航司）、`scripts/build_airport_names_zh.py`（中文机场名）、`scripts/build_stations.py --countries CN`（火车站坐标，`app/data/stations.json` 缺省时地图火车线路按城市级解析）；许可与来源见 `app/data/ATTRIBUTION.md`
- 地图边界数据（可选，需要联网；产物 `web/public/geo/*.geojson` 已提交，构建/部署无需重跑）：在仓库根目录执行 `./backend/.venv/bin/python scripts/build_boundaries.py`（Natural Earth 国家 / 省州边界）和 `./backend/.venv/bin/python scripts/build_cn_cities.py`（DataV.GeoAtlas 中国地级市边界），来源见 `web/public/geo/ATTRIBUTION.md`
- 前端（在 `web/`，Node 22）：`npm install`；`npm test`；`npm run lint`；`npm run typecheck`；`npm run build`；`npm run dev`
- CI（`.github/workflows/ci.yml`，push `main` 与 PR 自动运行）：后端 job 跑 `ruff check .`、`ruff format --check .`、`pytest -q`；前端 job 跑 `npm ci`、`npm run lint`、`npm run typecheck`、`npm test`、`npm run build`。CI 不启动 PostgreSQL / Redis / MinIO，后端测试仍用 SQLite 内存库。
- 备份 / 恢复（仅服务器，需 `docker compose`；本地不要运行）：`./scripts/backup.sh`、`./scripts/restore.sh backups/<ts>`（见 `docs/backup.md`）
- 部署（仅服务器；本地不要运行）：`./deploy.sh [APP_DIR]` = git pull → 备份 → 重建 → 迁移 → 健康检查 → 清理。pull 后 HEAD 没变且 api/web 健康时**跳过备份/构建/迁移**直接退出；改过未跟踪的 `.env` 或想强制重建用 `FORCE_DEPLOY=1 ./deploy.sh`；备份份数用 `KEEP_BACKUPS=n`。远端历史被改写（force push）导致无法快进时，脚本只在**工作区无未提交改动**的前提下自动 `reset --hard` 对齐上游；有改动则中止并提示，绝不静默覆盖。
- 测试用 SQLite 内存库，Postgres 专有特性（如 PostGIS）不要把测试依赖在 SQLite 上。
- 变更后端 schema 时必须新增 Alembic migration（按编号顺序递增，当前 head：`0036_password_age`）。
- 附件二进制走 `StorageProvider`（S3/MinIO），数据库只存 `storage_key` 与元数据；测试用内存 provider，不依赖 MinIO。
