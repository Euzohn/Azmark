<p align="center">
  <a href="./README.en.md">English</a> · <a href="./README.md">中文</a>
</p>

<p align="center">
  <img src="./assets/readme/hero-en.svg" width="100%" alt="Azmark — a self-hosted, AI-native personal travel OS">
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-b45309" alt="License: Apache-2.0"></a>
  &nbsp;
  <img src="https://img.shields.io/badge/self--hosted-20252b" alt="Self-hosted">
  &nbsp;
  <img src="https://img.shields.io/badge/FastAPI%20%C2%B7%20Next.js%20%C2%B7%20TypeScript-626b76" alt="Stack: FastAPI · Next.js · TypeScript">
  &nbsp;
  <img src="https://img.shields.io/badge/PostgreSQL-PostGIS-0f766e" alt="PostgreSQL + PostGIS">
  &nbsp;
  <a href="https://github.com/Euzohn/Azmark/actions/workflows/ci.yml"><img src="https://github.com/Euzohn/Azmark/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  &nbsp;
  <a href="https://github.com/Euzohn/Azmark/releases"><img src="https://img.shields.io/github/v/release/Euzohn/Azmark?color=b45309&label=release" alt="Release"></a>
</p>

**Azmark (行迹)** is an open-source, self-hosted, AI-native personal travel log and data management system. It turns every flight, train ride and journey into a travel logbook that belongs to you alone — the data lives on your own server, with no third-party cloud account in the loop.

> 自托管、AI 原生的个人旅行 OS——每段航班、火车与旅程，都记在只属于你自己的手账里。

<p align="center">
  <a href="./assets/readme/screenshots/dashboard-en.webp">
    <img src="./assets/readme/screenshots/dashboard-en.webp" width="100%" alt="Dashboard: key metrics, upcoming departures and recent records across types">
  </a>
  <br>
  <sub><b>Dashboard</b> · your next departure, travel footprint and latest records in one view.</sub>
</p>

See [`AGENTS.md`](./AGENTS.md) for repository conventions, [`CHANGELOG.md`](./CHANGELOG.md) for the changelog, [`docs/backup.md`](./docs/backup.md) for backup / restore operations, [`docs/mcp.md`](./docs/mcp.md) for MCP integration, and [`docs/reverse-proxy.md`](./docs/reverse-proxy.md) for reverse proxying and audit client IPs.

## Table of contents

- [Implemented](#implemented)
- [Why it's different](#why-its-different)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Agent / API access](#agent--api-access)
- [Quick deploy (server)](#quick-deploy-server)
- [Local development](#local-development)
- [Operations](#operations)
- [Security](#security)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Implemented

| Module | Capabilities |
| --- | --- |
| Accounts | Login (JWT bearer), current user, change username / password (no email required); password-change reminder (admin-configurable day threshold, 0 = off); self-registration is closed by default and admins can open it with a bot challenge (built-in arithmetic / Cloudflare Turnstile) |
| Admin | Admin-created accounts, password reset, enable / disable and role changes; system settings (registration toggle, captcha, SMTP — credentials encrypted at rest, never echoed back — and the password-change reminder threshold); per-user storage quotas (instance default + per-user override, 0 = unlimited, uploads over the cap are rejected); global action log and system stats |
| Flights | Detail, edit, delete, AI / form entry; auto-completed once the end day passes |
| Trains | Detail, edit, delete, AI / form entry; auto-completed once the end day passes |
| Other transport | Detail, edit, delete, AI / form entry; auto-completed once the end day passes |
| Hotels | Stay records (check-in / check-out, room type, encrypted confirmation number, address, price); trip grouping, deduplication, status inference (auto-completed after the check-out day) |
| Places | Saved places (airport / station / city / restaurant etc.) with coordinates and timezone; the detail page lists linked activities and visits across trips, and can create a linked activity or log a quick visit |
| Activities | Activity records (type, time, place, price, notes); trip members on the timeline |
| Expenses | Multi-currency expenses with categories and exchange-rate conversion; linkable to transport / hotel / activity or trip, included in expense statistics |
| Notes | Free-form notes, optionally linked to a trip |
| Records | Unified records list (flight / train / other): search, type / status / trip / date filters, sorting and pagination |
| Trips | A trip groups flights, trains, hotels and activities, and aggregates its expenses, notes and photos; linked photos become travel covers, with manual cover selection and direct upload; ordering within a trip; status advances with the dates (planned → ongoing → completed) |
| Attachments | Upload / download / delete boarding passes and receipts per record (transport, hotel, activity; S3-compatible storage · MinIO); uploads are subject to per-user storage quotas |
| Photos | Standalone album: JPEG / PNG / WebP / GIF uploads (incl. DJI-style MPO multi-frame JPEG), EXIF capture time & GPS extraction, thumbnails; trip photo section, map photo layer; smart organize suggests trip filing by capture time / location, applied only after confirmation |
| Map | Flight great-circle arcs + schematic train / other-transport lines + place / stay pins and photo dots, switchable layers; year filters show places by actual activity/visit year; stop labels follow zoom (city clusters ↔ individual stations, collision-aware); "Visited area" highlights the countries — then provinces / states, then China's prefecture-level cities — that contain your points, switching by zoom or pinned manually (MapLibre GL · OpenFreeMap; optional station registry, city-level fallback; boundaries from Natural Earth public-domain data and DataV.GeoAtlas China city data) |
| Timeline | Every transport record in chronological order |
| Dashboard | Key metrics, upcoming departures, recent records across types |
| Statistics | Flight / train breakdowns, year / month / day distributions, expense composition (no overlap with dashboard metrics) |
| Year in review | Travel Wrapped: an annual summary (distance / footprint / top airlines, airports & stations / longest journey / spend), entered from Statistics, full-screen chapters |
| Audit log | Account, records, trips, attachments, AI, import / export and auto-advanced status (aggregated counts) actions; client IP and its salted hash |
| Agent access | Personal access tokens (read / write scopes, revocable, rate-limited per token); scripts and AI agents can call the REST API directly |
| MCP | MCP server (Streamable HTTP): read-only tools plus write proposals for `write`-scope tokens; Claude / Cursor connect to `/api/v1/mcp` with an access token |
| Pending actions | Writes submitted by agents via MCP never apply immediately — a user must approve them on the web "Pending" page; the confirm endpoint rejects tokens, so an agent can never approve its own proposal |
| AI assistant | Chat, natural-language entry / search, tool calling, screenshot extraction (flights / trains / hotel confirmations), pending writes, AI travel journal (memories / summaries / timelines / city stories / annual reports); per-user model settings |
| i18n | zh-CN / en-US, light / dark / system theme, six accent families (Deep Tidal, Open Harbor, Trail Moss, Warm Dune, Dusk Blue, Vintage Plum), mobile bottom navigation |

## Why it's different

- **Your data, your server** — self-hosted; PostgreSQL + PostGIS on your machine, never routed through a third-party account.
- **A travel logbook, not a spreadsheet** — an editorial interface: great-circle route map, timeline and trip grouping instead of cold tables.
- **AI-native, but controlled** — AI operates only through a tool layer bound to the current user and never touches the database directly; destructive operations require explicit user confirmation; web / email / file content is always treated as untrusted to defend against prompt injection.
- **Same-origin proxy** — the browser only ever talks to `web`; the backend is never exposed, shrinking the attack surface.

## Screenshots

Start with what is next, trace the footprint on the map, organize each journey into a trip, then revisit the year as a story. Every screenshot below comes from a running Azmark instance.

<p align="center">
  <a href="./assets/readme/screenshots/map-en.webp">
    <img src="./assets/readme/screenshots/map-en.webp" width="66%" align="middle" alt="Map: flight great-circle arcs and train lines, with place / stay / photo layers">
  </a>
  <a href="./assets/readme/screenshots/mobile-en.webp">
    <img src="./assets/readme/screenshots/mobile-en.webp" width="29%" align="middle" alt="Mobile: statistics page with bottom navigation">
  </a>
  <br>
  <sub><b>Map</b> · trace the footprint on one world map　·　<b>Mobile</b> · statistics and bottom navigation rearranged for narrow screens</sub>
</p>

<p align="center">
  <a href="./assets/readme/screenshots/trip-en.webp">
    <img src="./assets/readme/screenshots/trip-en.webp" width="49%" alt="Trips: grouped by trip, status advancing with the dates (planned / ongoing / completed)">
  </a>
  <a href="./assets/readme/screenshots/wrapped-en.webp">
    <img src="./assets/readme/screenshots/wrapped-en.webp" width="49%" alt="Travel Wrapped: a full-screen, chapter-based year in review">
  </a>
  <br>
  <sub><b>Trips</b> · transport, stays, activities and photos grouped into one journey　·　<b>Year in Review</b> · a year turned into a story you can revisit</sub>
</p>

## Architecture

<p align="center">
  <img src="./assets/readme/architecture-en.svg" width="100%" alt="Deployment architecture: same-origin proxy, only web exposed, isolated internal network">
</p>

The browser only talks to `web` (public port `WEB_PORT`, default 3000). `web` forwards `/api/*` to `api` (FastAPI) over the compose internal network; `api` then connects to `postgres`, `redis` and `minio`. None of `api` / `postgres` / `redis` / `minio` publish a host port.

Attachment binaries live in MinIO (S3-compatible); the database stores only the `storage_key` and metadata. Downloads stream through the API after authentication and never expose the bucket.

```
backend/   FastAPI + SQLAlchemy 2 + Alembic (PostgreSQL + PostGIS)
web/       Next.js (App Router) + TypeScript + Tailwind + MapLibre GL
docker-compose.yml   postgres / redis / minio / api / web
```

## Agent / API access

"Settings → Access tokens" creates personal access tokens (`azm_…`) for scripts, CLIs or AI agents to call the REST API. A token is shown once at creation; only its hash is stored in the database.

```bash
curl http://<server-ip>:3000/api/v1/auth/me \
  -H "Authorization: Bearer azm_xxx"
```

- `read` tokens can only `GET`; `write` tokens can create / update / delete (destructive operations still go through the confirmation flow).
- Tokens can be revoked or deleted at any time; a revoked or expired token stops working immediately.
- Each token defaults to 120 requests per minute (`PAT_RATE_LIMIT_PER_MINUTE`, 0 disables).
- OpenAPI description: `/api/v1/openapi.json`.

### MCP (read-only + write proposals)

The same tool layer is exposed to Claude, Cursor and other clients through an MCP server over Streamable HTTP; the credential is still a personal access token:

```json
{
  "mcpServers": {
    "azmark": {
      "type": "http",
      "url": "http://<server-ip>:3000/api/v1/mcp",
      "headers": { "Authorization": "Bearer azm_xxx" }
    }
  }
}
```

Read-only tools: `search_records` / `get_record` / `search_hotels` / `get_hotel` / `list_trips` / `get_trip` / `get_statistics` / `search_expenses` / `search_notes` / `search_places` / `search_activities`. A `write`-scope token additionally unlocks `create_record` / `update_record` to propose creating or changing a record of **any type** (flight / train / other transport / hotel / trip / expense / note / place / activity), but **they never write to the database directly** — they produce a "pending action" that only takes effect after a user approves it on the web "Pending" page (spec #69); an agent cannot approve its own proposal, and deletion is not exposed through MCP. Full configuration, curl verification and troubleshooting: [`docs/mcp.md`](./docs/mcp.md).

## Quick deploy (server)

Prerequisite: Docker Engine + the Compose plugin installed on the server.

```bash
git clone https://github.com/Euzohn/Azmark.git azmark && cd azmark
cp .env.example .env
openssl rand -hex 24    # POSTGRES_PASSWORD
openssl rand -hex 32    # SECRET_KEY
# Edit .env: fill in the two values above, set CORS_ORIGINS=http://<server-ip>:3000
./deploy.sh
```

`deploy.sh` pulls the code → backs up the database → rebuilds containers → runs migrations → health-checks → cleans up. If `git pull` finds no new commits and the services are healthy, it skips backup / build / migration and exits (force a rebuild with `FORCE_DEPLOY=1 ./deploy.sh`). When it finishes, open `http://<server-ip>:3000` → sign in as the first admin (see below) → create accounts on the Admin page (or enable self-registration) → add a flight → watch the great-circle route appear on the map.

> The audit log records real client IPs once `TRUSTED_PROXIES` is set in `.env` (to the compose network's subnet), including with direct :3000 access — the audit is written by the api, whose direct peer is the web container. See [`docs/reverse-proxy.md`](./docs/reverse-proxy.md). A host-level nginx can additionally lock the port down and prevent X-Forwarded-For spoofing.

First admin (pick one):

```bash
# A. Set ADMIN_EMAIL / ADMIN_PASSWORD in .env (optionally ADMIN_USERNAME); created automatically on first start
# B. Create it manually on the server (password prompted, or append --password)
docker compose exec api python -m app create-admin --username admin --email you@example.com
```

After an admin logs in, an "Admin" entry appears in the sidebar with users, the global action log and system statistics — admins can also create users, reset passwords, open self-registration and configure the bot challenge (arithmetic / Turnstile) and SMTP email settings, and set storage quotas for regular users (an instance default in system settings, per-user overrides in the user list; 0 = unlimited).

Attachments use the MinIO bundled in compose. Change `S3_SECRET_KEY` in `.env` (at least 8 characters). The bucket is created automatically by the API on first upload. `deploy.sh` only backs up the PostgreSQL database; attachments live in the `minio_data` volume — back that volume up separately (e.g. periodic volume snapshots / exports). For external S3 / R2 / OSS, set `S3_ENDPOINT`, `S3_REGION`, `S3_USE_SSL`, `S3_ADDRESSING_STYLE` and create the bucket in advance.

> The open-source edition of MinIO is archived. Compose pulls the last open-source release from `docker.1panel.live` with a pinned digest by default; if your server can reach Docker Hub directly, set `MINIO_IMAGE=minio/minio:RELEASE.2025-09-07T16-13-09Z` in `.env`.

> Backend image builds default to the Tsinghua PyPI mirror so servers don't stall on the official index. Override with `PIP_INDEX_URL` in `.env`. Frontend builds work the same way: npm defaults to npmmirror, overridable via `NPM_REGISTRY`.

> `POSTGRES_PASSWORD` must contain only URL-safe characters (hex recommended), otherwise the internal `DATABASE_URL` breaks. Cloud servers need inbound TCP 3000 open in the security group; do not open 8000/5432/6379/9000/9001.

## Local development

> Write code locally only — **do not deploy or start resident services locally** (no `docker compose up`). Local verification is limited to: backend SQLite tests + ruff; frontend lint + typecheck + build. Anything needing PostgreSQL / Redis is verified on the server.

<details>
<summary>Backend</summary>

```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements-dev.txt

# Tests (SQLite in-memory + in-memory StorageProvider; no resident services)
./.venv/bin/pytest -q
./.venv/bin/ruff check .
./.venv/bin/ruff format --check .
```

When you need PostgreSQL (on the server):

```bash
DATABASE_URL=postgresql+psycopg://azmark:azmark@localhost:5432/azmark ./.venv/bin/alembic upgrade head
DATABASE_URL=... ./.venv/bin/uvicorn app.main:app --reload
```
</details>

<details>
<summary>Frontend</summary>

```bash
cd web
npm install
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm run build
```

The frontend uses a **same-origin proxy** by default: the browser only talks to web (`/api/v1/...`), and the Next.js server forwards to the backend. The local development target is `http://localhost:8000`; in Docker deployments it is `http://api:8000` (see `API_INTERNAL_URL` in `web/next.config.ts`, injected at build time). The backend never exposes a port externally.
</details>

## Operations

<details>
<summary>Backup / restore</summary>

```bash
# Backup
docker compose exec -T postgres pg_dump -U azmark azmark | gzip > azmark-$(date +%F).sql.gz
# Restore
gunzip -c azmark-YYYY-MM-DD.sql.gz | docker compose exec -T postgres psql -U azmark -d azmark
```

Data lives in the named volume `azmark_postgres_data`. When there are updates, `deploy.sh` backs up before migrating into `backups/`, keeping the latest 7 by default (`KEEP_BACKUPS=14` to change).
</details>

<details>
<summary>Upgrades</summary>

```bash
./deploy.sh          # git pull; only backs up + rebuilds + migrates + health-checks when there are updates, otherwise skips
```
</details>

<details>
<summary>Forgotten password (no email recovery)</summary>

While logged in, change it under "Settings → Account security". If you can't log in, use a one-shot command (replace the username / new password):

```bash
docker compose exec api python -c "from app.core.db import SessionLocal; from app.models import User; from app.core.security import hash_password; db=SessionLocal(); u=db.query(User).filter_by(username='alice').first(); u.password_hash=hash_password('newpass123'); db.commit(); print('ok')"
```
</details>

<details>
<summary>Common pitfalls</summary>

- **Port conflicts**: only web publishes a port (`WEB_PORT`). If host port 3000 is taken, change `WEB_PORT` and update `CORS_ORIGINS` to match.
- **Want to block direct :3000 access after adding nginx**: web publishes 3000 by default; set `WEB_BIND_IP=127.0.0.1` in `.env` so only the local proxy can reach it.
- **Audit log shows a `172.21.0.x` client**: `TRUSTED_PROXIES` is unset or does not match the compose network, so the api ignores the X-Forwarded-For forwarded by the web container; configure it per [`docs/reverse-proxy.md`](./docs/reverse-proxy.md) and run `docker compose up -d api`. If it shows `172.21.0.1` (the bridge gateway), check iptables for a non-standard MASQUERADE rule.
- **Special characters in the database password**: `POSTGRES_PASSWORD` is interpolated into `DATABASE_URL` and must be URL-safe (use `openssl rand -hex 24`).
- **Changed the password but auth still fails**: the Postgres password is only written on first initialization of the data volume. After editing `.env`, either `docker compose down -v` and recreate (wipes the database), or `docker compose exec postgres psql -U azmark -c "ALTER USER azmark WITH PASSWORD '<new-password>';"`.
- **Changed env vars with no effect**: `API_INTERNAL_URL` is injected at Next **build** time — after changing it, run `docker compose build web` then `up -d`.
- **Backend is not public**: `api` is reachable only as `http://api:8000` on the internal network; external health checks go through `http://localhost:3000/api/v1/health`.
</details>

## Security

- All user data is isolated server-side by `user_id`; cross-user access always returns 404/403.
- Sensitive fields such as PNR, ticket numbers and credential numbers are encrypted at rest; logs and audit entries never emit plaintext; client IPs are stored as the raw address plus a salted hash (for traceability and stable correlation).
- AI operates only through a tool layer bound to the current user and never touches the database directly; destructive operations require explicit user confirmation; web / email / file content is always treated as untrusted input, defending against prompt injection.
- Attachments always download through the authenticated API stream; the storage bucket is never exposed.
- Personal access tokens default to read-only, are revocable at any time, and are rate-limited per token.
- The password-change reminder is a non-blocking banner: admins set the day threshold (0 = off); an overdue notice can be dismissed (hidden for 7 days). Password age is computed server-side — the client never decides the policy.
- Minimal deployment surface: only `web` publishes a port; `api` / `postgres` / `redis` / `minio` stay on the internal network. Set strong `SECRET_KEY`, `S3_SECRET_KEY` and `POSTGRES_PASSWORD`.
- Every schema change goes through an Alembic migration; direct database edits are forbidden.

## Roadmap

- **MVP (done)** — accounts; flight / train / other transport records; trips; attachments; map / timeline / dashboard / statistics; audit log; AI chat with natural-language entry (including the confirmation flow); CSV / JSON import / export; zh-CN / en-US and mobile adaptation; personal access tokens.
- **P1 (done)** — hotels / stays, places, activities, expenses, notes, photos (standalone album + smart organize). OCR / boarding-pass parsing are not separate modules: image extraction is handled by the web AI assistant.
- **P2** — Travel Wrapped (Year in Review), AI travel journal, MCP, AI photo organization (done); remaining: email import, automation rules.
- **P3** — trip collaboration, family accounts, multi-user shared trips, public trip pages, native mobile apps, plugin ecosystem.

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Euzohn/Azmark&type=Date)](https://www.star-history.com/#Euzohn/Azmark&Date)

## Contributing

Issues and PRs are welcome. See [`AGENTS.md`](./AGENTS.md) for development conventions; highlights:

- Write code and run tests / static checks locally only — **do not start services locally** (database integration happens on the server).
- Backend schema changes must ship with an Alembic migration and tests (SQLite in-memory, no resident services).
- All frontend copy goes through i18n keys (zh-CN / en-US); hardcoded strings are forbidden.
- Commit messages follow Conventional Commits (`feat` / `fix` / `perf` / `docs` / `chore` …).

Before submitting, make sure these pass: backend `pytest -q`, `ruff check .`; frontend `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Deployment is performed by maintainers on the server via `./deploy.sh`.

## License

Apache-2.0 · Copyright 2026 Euzohn contributors, see [`LICENSE`](./LICENSE).
