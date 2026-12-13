# BIZMIND repository guidance

- Read `docs/PROJECT_STATE.md` and the relevant design documents at the start of each coding session. Inspect Git status when Git has been initialized. Preserve owner changes.
- Follow approved milestones. Phase 00 covers research and design. Wait for owner approval before Phase 01, destructive database operations, major scope changes, or requests to a live AI provider that could incur charges.
- Use Laravel conventions. Require explicit business context and membership policies for tenant records. Treat a platform administrator as a separate role. Keep credentials, private uploads and environment files outside the public web path and out of Git.
- Keep calculations and forecasting deterministic. Require provenance, track unavailable data explicitly, and label synthetic datasets and mock outputs. Use mock AI providers in automated tests.
- Keep runtime AI agents and Codex development specialists separate. Use the primary agent for routine changes. Delegate only focused, independent work when authorized and valuable. Limit development delegation to two concurrent direct children. Children must never spawn agents. The primary agent integrates and verifies results.
- Update the project state, task list and relevant design or operational documentation after meaningful changes. Record checks actually run and any unverified behavior.
