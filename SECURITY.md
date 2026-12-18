# Security Policy

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

To report a potential security vulnerability privately:

1. Use **GitHub Private Vulnerability Reporting** on this repository (`Security` → `Report a vulnerability` at [https://github.com/ivanleedorillo-ops/BIZMIND/security](https://github.com/ivanleedorillo-ops/BIZMIND/security)), or contact the maintainer privately through the repository profile.
2. Include enough detail to reproduce the issue safely:
    - Affected component, route, or file path.
    - Step-by-step reproduction instructions using synthetic or anonymized test data.
    - Potential security impact (e.g., tenant isolation, authentication/authorization, credential exposure, CSV formula injection, XSS, or AI prompt/egress boundary bypass).
    - Any suggested remediation if known.
3. **Never include live API keys, real customer data, or private production CSVs** in your report.

## Supported Versions

BIZMIND is currently in active V1.x development. Security fixes are applied to the latest `main` branch (`V1.6.x`).

| Version           | Supported                     |
| ----------------- | ----------------------------- |
| `V1.6.x` (`main`) | Yes                           |
| `< V1.6`          | No (upgrade to latest `main`) |

## Response & Disclosure Process

- **Acknowledgment:** The maintainer aims to acknowledge private reports within **72 hours**.
- **Triage & Fix:** Confirmed vulnerabilities are investigated, patched with regression tests, and prepared for release before public disclosure.
- **Coordinated Disclosure:** Please allow reasonable time for a fix to be verified and published before disclosing details publicly.

## Security Architecture & Operational Controls

For BIZMIND's threat assessment, multi-tenant authorization matrix, private upload handling, encrypted AI credential storage, and deployment isolation checklist, see [docs/SECURITY.md](docs/SECURITY.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
