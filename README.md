<p align="center">
  <img src="public/images/brand/bizmind-logo-horizontal.svg" alt="BIZMIND" height="44" />
</p>

# BIZMIND

### AI-Powered Business Intelligence & Strategic Decision Support

**Imagine, Plan, Build.**

BIZMIND is an independent, open-source business intelligence and strategic decision-support web application built with Laravel, React, TypeScript, and Phaser. It helps individuals, entrepreneurs, and growing businesses turn raw sales CSV files into verified financial analytics, rolling-origin revenue forecasts, and evidence-linked strategic reports — visualized alongside an interactive pixel-art AI Headquarters.

---

## Project Overview

Many small and mid-sized businesses collect sales records across POS exports, accounting spreadsheets, e-commerce platforms, or custom ledgers without a consistent way to validate coverage, measure true profitability, or turn numbers into structured operational priorities.

BIZMIND addresses this gap with two core engineering principles:

1. **Deterministic financial truth first:** Every revenue total, discount, signed credit note, gross margin, multi-year unit-cost shift, shipping ratio, and forecast error metric is calculated deterministically using exact arbitrary-precision decimal arithmetic (`brick/math`) — never invented by a language model.
2. **Evidence-constrained AI strategy:** A five-agent workflow (Mira, Jon, Lina, Amara, and Dev) interprets only verified aggregate evidence and outputs structured recommendations validated by 21 automated consistency checks before publication.

**Current maturity:** Locally verified **V1.6.4** release candidate (unreleased local working tree; latest published public release on `origin/main` is **V1.6.2**). Core CSV ingestion, deterministic analytics, statistical forecasting, multi-agent workflow orchestration, print-ready A4 reports, partial-period-safe CSV exports, and the Pixel Office work end to end in local/self-hosted environments. Public multi-tenant cloud hosting and V2 capabilities (non-CSV file ingestion, external market research) are not yet built.

---

## Key Features

### Implemented (V1.6.4)

- **Universal CSV Sales Ingestion & Normalization:** Smart Auto Import (`CsvFileInspector`, `DatasetClassifier`, `MiraSemanticMapper`, `ValueNormalizer`, `DataQualityAssessor`) supporting detailed invoices/receipts, auto-ID sales lines, signed credit notes/returns, daily/monthly/product/wide summaries, saved format profiles, duplicate detection, and dataset revisions.
- **Data Coverage & Leap-Year-Aware Growth Intelligence:** Distinguishes recorded sales days from owner-confirmed complete coverage, handles confirmed zero-sales closures, enforces strict comparability guards, and supports leap-year-aware calendar comparisons (`SalesAnalytics::VERSION = 11`).
- **Comprehensive Sales, Financial & Product Analytics:** Exact gross-to-net revenue bridge, discounts, signed credit notes, COGS, gross profit/margin, shipping and after-shipping profitability, multi-horizon comparisons (`7d`, `30d`, `90d`, `6m`, `12m`, `ytd`, `all`, `custom`), volume vs. price/mix driver decomposition, discount/margin leakage, weekday demand profiles, and product opportunity matrices.
- **Multi-Year Cost, Channel, Fulfillment & Credit Intelligence:** Standardized annual quantity-weighted multi-year unit-cost tracking (`TradingIntelligence`) with evidence-based financial materiality ranking and category rollups, annual channel/category trajectories with reconciled `GM %` and `After-ship %` columns and `newly_observed` zero-baseline handling, regional/channel shipping hotspots, and explicit-denominator credit-note exposure distinguishing company-wide vs. category-specific periods.
- **Privacy-Safe Customer & Account Intelligence:** Optional source-scoped pseudonymous account analytics (concentration, repeat purchase behavior, annual account drivers, historical inactivity) with owner-only private source-identifier lookup and collapsible historical context on short reporting windows. Raw customer IDs are never sent to external AI providers.
- **Deterministic Rolling-Origin Forecasting & Scenarios:** Weekly (`weekly-net-revenue-v2`) and monthly (`monthly-summary-v2`) statistical forecasting across strictly causal rolling-origin candidate models (including 12-week moving average, damped Holt trend, regime-aware exponential smoothing, naive, drift, and seasonal naive), MAE/RMSE/MAPE/WAPE/bias reporting, freshness tracking, elevated forecast-uncertainty disclosures, seasonal annualization warnings, causal structural-change notices, and 4-way separated analytical boundaries.
- **Five-Agent Evidence-Constrained Workflows & Lifecycle Management:** Queued orchestration of Mira (Data), Jon (Sales), Lina (Marketing), Amara (Review), and Dev (Executive Strategy) with Mock, Google Gemini, and OpenAI providers, encrypted credentials, atomic spend caps, cancellation, single compatible stage continuation, idempotent restarts, archival, and safe permanent deletion.
- **Interactive AI Headquarters (Pixel Office):** Full-viewport Phaser 3 isometric virtual office with 11 furnished rooms, code-rendered pixel-art characters, real-time workflow choreography synchronized with backend task events (HTTP polling or optional Laravel Reverb WebSockets), and an embedded multi-panel workspace dock.
- **Multi-Mode Strategic Reports & Exports:** 21-check validated strategic reports with balanced, chronologically verified 30-60-90 day roadmaps, authoritative cross-section review schedules, non-causal language protection, expanded risk registers, Executive Overview, 20-section Comprehensive Report, and Action Plan & Roadmap views, JSON export, explicit full-vs-partial calendar CSV profitability exports, and paginated A4 browser print/PDF layouts in Light and Dark themes.
- **Multi-Tenant Access, Security & Public Sync:** Email verification, password confirmation, two-factor authentication, passkeys, owner/staff/viewer business memberships, expiring role invitations, isolated platform administration, and deterministic documentation/GitHub Pages sync verification (`npm run sync:check`).

### Experimental / Optional

- **Real-time WebSocket updates via Laravel Reverb:** Supported as an opt-in local/staging service (`BIZMIND_HQ_REALTIME=true`); Headquarters falls back cleanly to authenticated HTTP polling by default.
- **Standalone Motion Graphics Showcase (`media/bizmind-showcase/`):** Code-driven Remotion project used to generate BIZMIND's showcase video (separate optional Node package; governed by the Remotion License — see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)).

### Planned (Future Releases — Not Yet Implemented)

- Native Excel (`.xlsx`), PDF, and image document ingestion.
- Additional domain intelligence teams (inventory, operating expenses, cash-flow ledgers) and external market research agents.
- Broader AI provider adapter compatibility and automated scheduled recurring analyses.
- Production Linux deployment templates and hosted multi-tenant hardening.

---

## How BIZMIND Works

```text
Sales CSV Upload (private storage, SHA-256 hash)
        │
        ▼
Inspection, Semantic Mapping, Normalization & Validation (Mira / Data Ingestion)
        │  → Atomic commit to tenant sales/summary ledger & dataset revision
        ▼
Deterministic Analytics & Coverage Intelligence (BigDecimal, Calculation v11)
        │  → Revenue bridge, growth, multi-year unit costs, shipping, credits, accounts
        ▼
Statistical Rolling-Origin Forecasting (Weekly v2 / Monthly v2)
        │  → Causal holdout evaluation, freshness calendar, conditional scenarios
        ▼
Five-Agent Evidence-Constrained Workflow (Database Queue: `workflows`)
        │  → Mira (A01) → Jon (A02) + Lina (A03) → Amara (A04 Review) → Dev (A05 Strategy)
        │  → Visualized live in AI Headquarters (Phaser 3 Pixel Office)
        ▼
Deterministic 21-Check Report Validation & Publication
        │  → Executive Overview · 20-Section Comprehensive Report · Action Plan & A4 PDF / JSON / CSV
```

---

## Technology Stack

| Layer                   | Technologies & Verified Versions                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**             | PHP `^8.3`, Laravel `^13.17`, Laravel Fortify `^1.45`, Inertia Laravel `^3.0`, Laravel Wayfinder, `brick/math` `^1.0`           |
| **Frontend**            | React `19.2`, TypeScript `5.7`, Inertia React `^3.0`, Tailwind CSS `^4.0`, Radix UI, Chart.js `4.6`, Lucide Icons               |
| **Interactive Office**  | Phaser `3.90` (code-rendered isometric pixel-art scene, A* pathfinding, event-driven agent choreography)                        |
| **Database & Queue**    | MariaDB `10.11+` (development & integration tests), SQLite (automated feature/unit tests), Laravel `database` queue & scheduler |
| **Realtime (Optional)** | Laravel Reverb `1.15`, Laravel Echo `2.6`, `pusher-js` `8.6`                                                                    |
| **AI Providers**        | Built-in Deterministic Mock (`mock-deterministic-v1`), Google Gemini API, OpenAI Responses API                                  |
| **Tooling & QA**        | Vite+ (`vp build`, `vp check`), Vitest `5.1`, PHPUnit `12.5`, Laravel Pint `1.27`, Larastan / PHPStan `3.9`                     |

---

## Installation

### Prerequisites

- **PHP 8.3+** with standard Laravel extensions (`pdo_mysql`, `pdo_sqlite`, `mbstring`, `openssl`, `fileinfo`, `bcmath` / `ctype`)
- **Composer 2**
- **Node.js 24 LTS** and **npm**
- **MariaDB 10.11+** (or MySQL 8 compatible; XAMPP on Windows works well for MariaDB)

### 1. Clone and Install Dependencies

```bash
git clone https://github.com/ivanleedorillo-ops/BIZMIND.git
cd BIZMIND
composer install
npm ci
```

> **Windows / XAMPP note:** Keep the repository's root `.htaccess` (`Require all denied`) in place if the project lives inside XAMPP's `htdocs` directory so private files cannot be served directly through Apache. Always serve BIZMIND via Laravel's loopback server (`php artisan serve`) or a dedicated vhost pointing strictly to `public/`.

### 2. Configure Environment & Database

Create `.env` from `.env.example` and generate an application key:

```bash
cp .env.example .env
php artisan key:generate
```

Provision a dedicated empty MariaDB schema (for example `bizmind_dev`) and a dedicated database user with privileges restricted to that schema, then update `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in `.env`. Keep `.env` and `.env.testing` outside Git.

### 3. Run Migrations, Seeders & Build Assets

```bash
php artisan migrate --seed
npm run build
```

### 4. Start Application Services

Run each service in its own terminal from the project root:

```powershell
# Terminal 1: Web server
php artisan serve --host=127.0.0.1 --port=8000 --tries=1

# Terminal 2: Workflow queue worker (required for analysis runs)
php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45

# Terminal 3: Task scheduler (lease recovery & upload cleanup)
php artisan schedule:work

# Terminal 4 (optional): Realtime WebSockets if BIZMIND_HQ_REALTIME=true
php artisan reverb:start
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Local verification emails are written to `storage/logs/local-mail-*.log` when `MAIL_MAILER=log` is enabled.

> **Important after upgrades:** Always restart the `queue:work` process (`php artisan queue:restart` and start a fresh worker) after pulling code changes so the worker loads updated calculation versions and workflow services.

### 5. Running Tests & Quality Checks

```bash
# PHP SQLite test suite
php artisan test

# Separate MariaDB integration suite (requires dedicated bizmind_test schema in .env.testing)
php artisan migrate --env=testing
php vendor/bin/phpunit -c phpunit.mariadb.xml

# Frontend tests, office simulation tests, type checking, linting, and PHP style
npm test
node --test tests/Frontend/office-life.test.mjs
npm run types:check
npm run check
composer lint:check
```

---

## AI Provider Configuration

BIZMIND ships with **Mock Mode** enabled by default (`mock-deterministic-v1`) so you can import CSVs, inspect analytics, run forecasts, and test the full five-agent Headquarters workflow offline at zero API cost.

Live external AI inference is **disabled by default** (`BIZMIND_OPENAI_LIVE_ENABLED=false`, `BIZMIND_GEMINI_LIVE_ENABLED=false`) and requires explicit configuration:

| Provider           | Supported Models (Verified in Code)                                                                                                                          | Configuration & Billing Notes                                                                                                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mock (Default)** | `mock-deterministic-v1`                                                                                                                                      | Built-in deterministic responses for local testing and demonstrations; no external requests.                                                                                                                                                                              |
| **Google Gemini**  | `gemini-3.5-flash-lite` (default), `gemini-3.5-flash`, `gemini-flash-lite-latest`, `gemini-flash-latest`, legacy `gemini-2.5-flash`, `gemini-2.5-flash-lite` | Requires your own Google AI Studio API key (`GEMINI_API_KEY` in `.env` or encrypted via **Admin → AI Configuration**) and `BIZMIND_GEMINI_LIVE_ENABLED=true`. Free-tier quotas, rate limits (`429`/`503`), and availability are enforced by Google and are not unlimited. |
| **OpenAI**         | `gpt-6-luna`, `gpt-4.1-mini-2025-04-14`                                                                                                                      | Paid API via encrypted credential in **Admin → AI Configuration** with `BIZMIND_OPENAI_LIVE_ENABLED=true` and explicit per-run, daily, and monthly micro-USD budget caps (`BIZMIND_LIVE_*_MICROUSD`).                                                                     |

### Key Security & Output Expectations

- **Bring your own key:** BIZMIND does not provide hosted or unlimited AI access.
- **Credential protection:** Database-stored API keys are encrypted with Laravel's `APP_KEY`, masked in UI responses, and excluded from logs. Never commit `.env` or API keys.
- **Privacy boundary:** External providers receive only compact, typed aggregate evidence scalars and option IDs — never raw CSV files or raw customer identifiers.
- **Model variability:** Strategic phrasing and prioritization vary across providers and models; all numerical tables and financial reconciliations remain server-computed and validated.

See [docs/AI_CONFIGURATION.md](docs/AI_CONFIGURATION.md) and [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) for detailed settings.

---

## Screenshots & Demonstration

All screenshots below were captured directly from BIZMIND running on synthetic demonstration data (`HarvestMart Demo`):

|                        AI Headquarters (Single-Page Pixel Office)                        |                      Sales Overview & Coverage Intelligence                       |
| :--------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------: |
| ![AI Headquarters](media/bizmind-showcase/public/assets/captures/hq-workspace-light.png) | ![Sales Overview](media/bizmind-showcase/public/assets/captures/ui-analytics.png) |

|                            Statistical Revenue Forecast                            |                        20-Section Strategic Consultancy Report                         |
| :--------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------: |
| ![Revenue Forecast](media/bizmind-showcase/public/assets/captures/ui-forecast.png) | ![Strategic Report](media/bizmind-showcase/public/assets/captures/ui-report-cover.png) |

For a guided walkthrough using the bundled synthetic fixtures, see [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) and [docs/CSV_IMPORT_DEMO.md](docs/CSV_IMPORT_DEMO.md).

---

## Development Status

- **Latest locally verified version:** **V1.6.4** (unreleased local release candidate awaiting final live evaluation and maintainer publication; see [CHANGELOG.md](CHANGELOG.md) and [docs/V1_6_4_QUALITY_REFINEMENT.md](docs/V1_6_4_QUALITY_REFINEMENT.md)).
- **Latest published public release (`origin/main` & GitHub Pages):** **V1.6.2** (see [docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md](docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md); earlier historical milestones remain documented chronologically in [CHANGELOG.md](CHANGELOG.md) and [docs/PROJECT_STATE.md](docs/PROJECT_STATE.md)).
- **Known V1 limitations:**
    - Single-currency sales CSV scope per business; operating expenses, inventory stock levels, carrier contracts, and balance-sheet cash flow are outside V1 sales exports.
    - Gross profit and after-shipping profit are explicitly distinguished from net profit.
    - Statistical time-series forecasts extrapolate historical patterns only and require minimum consecutive history.
    - Windows PHP CLI lacks `PCNTL` hard worker timeouts; production deployments should use Linux with supervised queue workers (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

---

## Roadmap

- **V1.x (Current Series — Sales Intelligence & Reliability):** Ongoing refinement of CSV ingestion compatibility, deterministic analytics accuracy, forecasting reliability, report presentation, and workflow stability.
- **V2.x (Planned Future Milestones):**
    - Broader document and spreadsheet ingestion (Excel `.xlsx`, multi-table business exports).
    - Cross-data intelligence incorporating expenses, inventory, and operational ledgers.
    - Additional domain intelligence agents and broader AI provider adapter support.
    - Scheduled recurring analyses and production staging deployment templates.

---

## Documentation

| Document                                                                                                                                                     | Description                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Architecture](docs/ARCHITECTURE.md) & [System Diagrams](docs/SYSTEM_DIAGRAMS.md)                                                                            | Application layers, boundaries, Mermaid use-case, DFD, activity, and sequence diagrams                                                                            |
| [Database Schema](docs/DATABASE_SCHEMA.md)                                                                                                                   | Entity-relationship diagrams, tenant keys, and integrity rules                                                                                                    |
| [Sales Imports](docs/SALES_IMPORTS.md) & [Sales Analytics](docs/SALES_ANALYTICS.md)                                                                          | Universal CSV ingestion, coverage intelligence, and deterministic financial calculations                                                                          |
| [Sales Forecasts](docs/SALES_FORECASTS.md) & [Strategic Reports](docs/STRATEGIC_REPORTS.md)                                                                  | Rolling-origin forecasting, validation rules, and report structure                                                                                                |
| [Agent Specifications](docs/AGENT_SPECIFICATIONS.md) & [AI Headquarters](docs/AI_HEADQUARTERS.md)                                                            | Five-agent workflow orchestration, event protocol, and Phaser office architecture                                                                                 |
| [AI Configuration](docs/AI_CONFIGURATION.md) & [API Documentation](docs/API_DOCUMENTATION.md)                                                                | Provider setup, budgets, retry handling, and internal routes                                                                                                      |
| [Deployment](docs/DEPLOYMENT.md) & [Backup & Recovery](docs/RECOVERY.md)                                                                                     | Local Windows/XAMPP runbook, Linux staging guidance, and restore drills                                                                                           |
| [Testing](docs/TESTING.md) & [Evaluation Methodology](docs/RESEARCH_NOTES.md)                                                                                | Automated verification strategy and evaluation methodology                                                                                                        |
| [V1.6.4 Quality Notes](docs/V1_6_4_QUALITY_REFINEMENT.md), [V1.6.3 Refinement](docs/V1_6_3_STRATEGIC_REFINEMENT.md) & [Project State](docs/PROJECT_STATE.md) | Latest V1.6.4 verification notes, V1.6.3 summary, historical milestones (including [V1.6.2](docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md)), and engineering log |
| [Public Sync Policy](docs/PUBLIC_SYNC_POLICY.md), [Changelog](CHANGELOG.md) & [Third-Party Licenses](THIRD_PARTY_LICENSES.md)                                | Offline README/Pages sync policy, verified version history, third-party dependency licenses, and asset provenance                                                 |

---

## Contributing

Contributions, bug reports, and documentation improvements are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and abide by our [Code of Conduct](CODE_OF_CONDUCT.md) before opening an issue or pull request.

---

## Security

Please **do not** report security vulnerabilities through public GitHub issues. Follow the private reporting instructions in [SECURITY.md](SECURITY.md). Technical threat modeling and tenant-isolation controls are documented in [docs/SECURITY.md](docs/SECURITY.md).

---

## License

BIZMIND's original source code, documentation, brand marks, code-rendered pixel-art workforce, and original synthesized audio are licensed under the **Apache License, Version 2.0** — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

Apache License 2.0 applies **only** to BIZMIND's original code and assets and does **not** override or replace the licenses of third-party dependencies, bundled fonts, or optional tooling:

- **Core application dependencies** (`composer.lock` & `package-lock.json`): MIT, BSD-2/3-Clause, Apache-2.0, ISC, and MPL-2.0 (unmodified build/testing dependencies), with zero GPL-only or AGPL packages.
- **Bundled fonts:** `Instrument Sans` and `JetBrains Mono` are licensed under the **SIL Open Font License 1.1 (`OFL-1.1`)**.
- **Optional showcase subproject (`media/bizmind-showcase/`):** Uses **Remotion** under the **Remotion License** (source-available, non-OSI — free for individuals, non-profits, and for-profit organizations with ≤3 employees; paid Remotion Company License required for larger for-profit teams re-rendering videos). The core BIZMIND application has **zero** Remotion dependency.

See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for the complete dependency, font, and asset provenance breakdown.

---

## Maintainer

Maintained by **Ivan Lee DOrillo** ([@ivanleedorillo-ops](https://github.com/ivanleedorillo-ops)).

---

## Disclaimer

BIZMIND provides deterministic sales calculations, statistical forecasts, and AI-assisted strategic recommendations strictly for **decision-support purposes**. Forecasts, hypothetical scenarios, and AI-generated recommendations are not financial advice, accounting audits, or guaranteed business outcomes. Always verify underlying source records, operating expenses, cash liquidity, and legal or tax obligations before making business commitments.
