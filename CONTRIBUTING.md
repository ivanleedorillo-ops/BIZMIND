# Contributing to BIZMIND

Thank you for your interest in contributing to **BIZMIND**! This guide explains how to report issues, propose improvements, set up a local development environment, and submit pull requests.

Please review and follow our [Code of Conduct](CODE_OF_CONDUCT.md) in all project interactions.

---

## Reporting Bugs

Before opening a bug report, please search existing issues to avoid duplicates. When filing a new issue using the **Bug Report** template, include:

- A clear summary of what happened vs. what you expected.
- Exact steps to reproduce (using synthetic or anonymized data — **never attach real customer records, private business CSVs, or API keys**).
- Environment details (OS, PHP version, Node.js version, MariaDB/SQLite version, browser).
- Relevant error messages, HTTP status codes, or redacted stack traces.

> **Security bugs:** Do **not** open a public issue for security vulnerabilities. Follow [SECURITY.md](SECURITY.md) instead.

---

## Proposing Features or Improvements

Open a **Feature Request** issue describing:

- The real business or developer problem you are solving.
- Proposed behavior and scope (noting whether it fits within V1 sales intelligence or future V2 capabilities).
- Any trade-offs around deterministic accuracy, tenant privacy, or AI provider usage.

Discuss larger architectural changes in an issue before opening a pull request.

---

## Development Workflow

1. **Fork** the repository on GitHub and clone your fork locally.
2. **Create a topic branch** from `main`:
    ```bash
    git checkout -b fix/short-description
    # or
    git checkout -b feat/short-description
    ```
3. **Install and run locally** following the [Installation](README.md#installation) instructions in `README.md`.
4. **Make focused, incremental changes.** Keep unrelated files untouched and preserve tenant isolation and deterministic financial calculations.
5. **Add or update tests** covering your change (use Mock AI mode and synthetic fixtures in automated tests — never call live paid AI providers in tests).
6. **Run local checks** before pushing:
    ```bash
    # PHP code style & static analysis
    composer lint:check
    composer types:check

    # PHP test suite (SQLite)
    php artisan test

    # MariaDB integration tests (when local bizmind_test schema is configured)
    php vendor/bin/phpunit -c phpunit.mariadb.xml

    # Frontend formatting, linting, types, tests, and build
    npm run check
    npm run types:check
    npm test
    node --test tests/Frontend/office-life.test.mjs
    npm run build
    ```
7. **Open a Pull Request** targeting `main` and fill out the PR template clearly.

---

## Coding & Architecture Expectations

- **Laravel conventions:** Use explicit business context, tenant policies, and parameterized queries. Never expose private uploads, `.env` files, or credentials under `public/`.
- **Deterministic financial calculations:** Use `brick/math` (`BigDecimal`) for monetary and percentage calculations. Track missing/unavailable data explicitly rather than coercing missing values to zero.
- **Privacy & AI safety:** Never pass raw CSV files, raw customer IDs, or secrets into AI provider prompts. Keep tests deterministic using `mock-deterministic-v1` and HTTP fakes.
- **Documentation:** Update relevant documentation (`docs/`, `CHANGELOG.md`) when adding or changing user-visible behavior.

---

## Review Process

Pull requests are reviewed by the maintainer for:

- Correctness, tenant security, and financial reconciliation.
- Passing CI checks (`.github/workflows/tests.yml`) and clear regression tests.
- Scope discipline and maintainability.

Feedback may request small revisions before merging. Thank you for helping make BIZMIND better!
