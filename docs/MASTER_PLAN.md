# BIZMIND master plan

Phase 00 planning baseline for owner review, 11 December 2026. Source requirements are BIZMIND Master Development Blueprint V2.0.

## Assessment and feasibility

Small business owners need reliable guidance from records that may have gaps, inconsistent formats and little analytical context. BIZMIND should let an owner trace a recommendation to a validated dataset, a reproducible metric or forecast, and the evidence review that precedes the report. Owner decisions remain manual. The first validation targets retail, restaurants and e-commerce using the same transaction model and three representative, labeled datasets.

| Area                      | Feasibility                            | Evidence or dependency                                                                                                                                                                 |
| ------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation and import     | High once tooling is available         | XAMPP PHP and MariaDB are compatible on paper. Composer, Node.js, NPM, database login and public-directory isolation still need verification.                                          |
| Analytics and forecasting | High for supported datasets            | PHP can compute reproducible summaries and simple baselines. Predictive usefulness depends on coverage and comparison with the naive baseline.                                         |
| Five-agent workflow       | Feasible with a bounded workflow       | Mock provider first. Validate replay, cost controls and evidence semantics before live evaluation. The five-role design has a measurable cost and latency tradeoff.                    |
| External AI               | Feasible, conditional                  | Requires authorized credentials, budget, provider availability, provider data-handling review and a synthetic live test. Deterministic modules and mock demonstration can run offline. |
| Live isometric HQ         | Feasible at modest scope               | A single scene with five stations and an accessible activity view is viable. Sprite detail and broad animation coverage carry extra asset and testing cost.                            |
| Capstone evaluation       | Feasible with data and reviewer access | Requires approved datasets and evaluation protocol. Multi-agent benefit is a research question.                                                                                        |

## MVP scope and completion gate

- Laravel authentication and account management, business registration and switching, owner/staff/viewer memberships, platform settings permission and tenant isolation. Basic member management includes owner-controlled role changes and member removal with a last-owner guard.
- A shared product/category and sales schema, bounded CSV imports with template, mapping, preview, quality checks, deduplication and history, and three industry fixture sets. Product and sales records are browsable and traceable to their import. Customer intelligence depends on the availability of usable data and follows the core MVP.
- Sales, revenue growth, transaction value, product and category analytics and conditional gross profit, plus a basic weekly revenue forecast with measured error and data sufficiency status.
- Five persistent runtime roles, mock execution, configurable Mode A provider and model, one owner-authorized real-provider validation, queue recovery and basic usage monitoring. Authentication, analytics, mock runs and stored reports remain useful independently of the real-provider milestone.
- A feature-flagged Phaser 3 office with five distinct agents and workstations, a collaboration area and live persisted task status through authorized Reverb channels. Phase 07 tests reloads, connection recovery and the core application with HQ disabled.
- Evidence-linked strategic reports with priorities, assumptions, outcome hypotheses, workflow history and basic report viewing. Evaluation covers imports, calculations, forecasts, security, orchestration and usability.

The MVP gate is an end-to-end, tenant-scoped walkthrough from a labeled CSV import to a stored report, with a correct forecast or an explicit data sufficiency result and traceable HQ status. The gate also requires a separately authorized live smoke test with synthetic data. A successful mock run provides development evidence and leaves the live-provider acceptance item open.

## Advanced scope

Add Excel import, richer industry extensions, customer retention and campaign evaluations when lawful data exists, inventory/expense analytics, refunds and adjustments, richer regional and currency behavior, product demand and supported seasonal forecasts, additional provider adapters, per-agent assignments, approved fallbacks, advanced HQ animation and inspection, PDF export, richer governance and recovery tooling, and scheduled weekly, twice-weekly or monthly analysis. Automatic provider routing and a Python forecasting service require a separate design decision. The early prototype remains a decision-support platform with a read-oriented business view.

## Approved-milestone sequence

| Phase         | Deliverable                                        | Acceptance evidence                                                                                                               |
| ------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 00            | Research, architecture and implementation proposal | Reviewed environment, diagrams, constraints, scope and decisions                                                                  |
| 01            | Project foundation                                 | Clean Laravel build, account flows, tenant roles and isolation smoke tests                                                        |
| 02            | Data intelligence                                  | CSV fixtures from all three categories, quality preview, atomic commit, provenance and deduplication                              |
| 03            | Business analytics                                 | Hand-checked aggregates and accessible charts using persisted business records                                                    |
| 04            | Forecasting                                        | Chronological evaluation and visible insufficient-history behavior                                                                |
| 05            | Multi-agent engine                                 | Mock workflow, evidence validation, bounded review, durable task recovery and usage ledger                                        |
| 06A           | AI configuration and first real provider           | Encrypted credentials, configurable Mode A and approved synthetic live test                                                       |
| 07A           | Basic AI Headquarters                              | Persisted events drive five agents, authorized broadcasting and verified replay                                                   |
| 08A           | Core reporting and MVP acceptance                  | Stored report, report history, supporting evidence, scoped staff/viewer invitation flow and complete MVP walkthrough              |
| 06B, 07B, 08B | Advanced release                                   | Additional adapters and hybrid assignments, extended HQ interactions, scheduling and PDF export, prioritized after MVP validation |
| 09            | Testing and optimization                           | Evaluation across target business types, performance checks, security verification and UAT                                        |
| 10            | Documentation and deployment                       | Reproducible setup and restore, research results, defense materials and demo guide                                                |

Budget enforcement and idempotency enter in Phase 05 ahead of external calls. Automated scheduling and PDF export enter after the MVP gate. Tests run within each milestone as well as in Phase 09.

## Principal technical risks

| Risk                                                      | Mitigation and trigger                                                                                                                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant isolation fails across jobs, reports or events     | Use explicit business scope, composite tenant keys and negative authorization tests across HTTP, queue and broadcast boundaries. Block release on any cross-business disclosure. |
| Unreliable import coverage creates misleading forecasts   | Require validated coverage metadata, calculate against a labeled dataset version and report insufficiency when the minimum history is absent.                                    |
| Recommendations cite valid IDs but misrepresent evidence  | Render numerical values from verified metric IDs, validate allowed evidence and use independent human scoring for semantic interpretation.                                       |
| Retries duplicate work or charges after a timeout         | Use state transition guards, atomic budget reservations, bounded retry policy and an ambiguous-attempt status with reconciliation.                                               |
| Runtime depends on an unstable environment                | Lock versions, verify MariaDB and frontend builds, and use a Linux worker for enforceable process-level timeouts before production-style use.                                    |
| Office production delays measurable features              | Ship a compact scene plus status panels and add asset detail after real workflow integration.                                                                                    |
| External provider unavailable, unapproved or unaffordable | Keep a complete mock flow and a separate real-provider gate. Display provider and mode on each run.                                                                              |
| Research claims exceed the evidence                       | Preregister scoring, compare architectures on identical inputs, report uncertainty and document study limits.                                                                    |

## Decisions for the project owner

| When                             | Decision                                                              | Proposed default                                                                                                                                                                  |
| -------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before Phase 01                  | Approve foundation scope, stack and work start                        | Laravel 13 React starter kit with TypeScript, XAMPP PHP and dedicated MariaDB development/test schemas, local Laravel HTTP listener.                                              |
| Before Phase 01 provisioning     | Approve install method and workspace/Git setup                        | Project-local tooling or an existing user-scoped installation, process-only PATH changes and local Git initialization. No external Git remote assumed.                            |
| Before enabling Apache           | Approve a host-level configuration or patched alternative             | Use loopback Laravel initially. If Apache is required, protect `htdocs/BIZMIND` under every active host and serve only `BIZMIND/public` on the designated local host.             |
| Before Phase 02                  | Approve sample sources, currency and sales semantics                  | Synthetic fixtures first. One base currency and an IANA timezone per business. Positive sales records with line discounts and optional costs. Confirm source coverage explicitly. |
| Before external calls            | Approve provider/model, payload policy and spend                      | OpenAI as the first candidate, synthetic data only, approval of the specific model, explicit application budget and provider project limit where available.                       |
| Before human evaluation          | Approve recruitment, dataset access, ethics and evaluation thresholds | Owner-approved consent and anonymization process. Blind paired review with predefined rubric.                                                                                     |
| Before production or public demo | Approve hosting, retention, backup and recovery targets               | Treat local XAMPP as development. Confirm data locations, access, incident process and restoration targets before public hosting.                                                 |

The owner can approve Phase 01 and the default provisioning path together. Later approvals apply when the relevant phase is reached. The [Phase 01 plan](PHASE_01_PLAN.md), [environment checklist](ENVIRONMENT.md) and [research design](RESEARCH_NOTES.md) contain the underlying checks.
