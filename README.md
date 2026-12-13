# BIZMIND

Transforming Business Data into Intelligent Decisions.

**Capstone title**  
BIZMIND: Design and Development of an AI-Powered Multi-Agent Business Intelligence and Strategic Marketing Decision Support System with an Interactive Isometric Pixel-Art Workforce Simulator.

**Status**  
The BIZMIND capstone prototype supports CSV imports, sales analytics, revenue forecasts, mock analysis, AI Headquarters and evidence-linked reports. The local rehearsal and isolated restore passed. Public hosting and live OpenAI validation remain separate acceptance steps. [Project state](docs/PROJECT_STATE.md)

## Capstone and operations

- [Demo guide and labeled datasets](docs/DEMO_GUIDE.md) · [Defense deck](docs/defense/BIZMIND-Capstone-Defense.pptx) · [Printable slides](docs/defense/BIZMIND-Capstone-Defense.pdf) · [AI Office replay](docs/defense/AI-Office-Replay.mp4)
- [Deployment runbook](docs/DEPLOYMENT.md) · [Backup and recovery](docs/RECOVERY.md)
- [Defense diagrams](docs/DEFENSE_DIAGRAMS.md) · [Research evidence and limits](docs/RESEARCH_NOTES.md#prototype-evaluation-and-limitations)

## Local development

Use PHP 8.3 or later supported by Laravel 13, Composer 2, Node.js 24 LTS and the local MariaDB service. This workstation's portable tools are under `.tooling`. Add the PHP and Node directories to the current shell's PATH when working locally. Keep the application's MariaDB account limited to `bizmind_dev` and the separate test account limited to `bizmind_test`.

```powershell
$bizmindToolRoot = Join-Path (Get-Location) '.tooling'
$env:Path = "$bizmindToolRoot\php-8.3.37;$bizmindToolRoot\node-v24.24.0-win-x64;$env:Path"
php .tooling/composer.phar install
npm.cmd ci
php artisan migrate --seed
npm.cmd run build
php artisan serve --host=127.0.0.1 --port=8000
```

Open [BIZMIND locally](http://127.0.0.1:8000). Keep the root Apache denial in place when XAMPP serves the parent `htdocs` directory. Development verification and reset messages go to `storage/logs/local-mail-*.log`. Treat those files as private because they contain temporary links.

Start a database queue worker and scheduler in separate shells to run mock analysis. See the [local queue commands](docs/MOCK_WORKFLOWS.md#queue-operation).

For private realtime Headquarters updates, start Reverb as a separate process. See the [Headquarters setup](docs/AI_HEADQUARTERS.md#private-realtime-updates).

Use `.env.example` as a template on a fresh machine and generate a local key with `php artisan key:generate`. Keep `.env` and `.env.testing` outside Git. Start from an empty dedicated schema when provisioning another installation. Run the SQLite feature suite with `php artisan test`. Run the separate MariaDB suite with `php artisan migrate --env=testing` followed by `php vendor/bin/phpunit --configuration phpunit.mariadb.xml` after confirming that `.env.testing` selects `bizmind_test`.

Git was initialized by the Windows sandbox account. If your Windows session reports a repository ownership warning, use `git -c safe.directory=C:/xampp/htdocs/BIZMIND status` to trust only this repository for that invocation.

## Project documents

| Document                                                                              | Contents                                                                  |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Master plan](docs/MASTER_PLAN.md)                                                    | Assessment, feasibility, scope, risks, milestones and approval decisions  |
| [Environment](docs/ENVIRONMENT.md)                                                    | Local inspection and compatibility checklist                              |
| [Architecture](docs/ARCHITECTURE.md)                                                  | System architecture, main flow, analytical design and directory structure |
| [Database schema](docs/DATABASE_SCHEMA.md)                                            | Entity relationship diagrams and tenant integrity rules                   |
| [Sales imports](docs/SALES_IMPORTS.md)                                                | CSV mapping, validation, preview, commit and synthetic fixtures           |
| [Sales analytics](docs/SALES_ANALYTICS.md)                                            | Calculations, coverage, dashboard filters and saved snapshots             |
| [Runtime agent specifications](docs/AGENT_SPECIFICATIONS.md)                          | Five-agent workflow, coordination, recovery and status model              |
| [API design](docs/API_DOCUMENTATION.md)                                               | Application interfaces, provider routing, usage and cost assumptions      |
| [Security](docs/SECURITY.md)                                                          | Threat assessment and defensive controls                                  |
| [Testing](docs/TESTING.md) and [research notes](docs/RESEARCH_NOTES.md)               | Verification, capstone evaluation and research design                     |
| [Phase 01 plan](docs/PHASE_01_PLAN.md)                                                | Foundation implementation sequence and acceptance checks                  |
| [Codex specialists](docs/CODEX_SUBAGENTS.md)                                          | Native development subagent configuration proposal                        |
| [Project state](docs/PROJECT_STATE.md) and [development log](docs/DEVELOPMENT_LOG.md) | Current status, blockers and verification record                          |
| [Tasks](TASKS.md), [changelog](CHANGELOG.md) and [agent guidance](AGENTS.md)          | Project memory and working practices                                      |
