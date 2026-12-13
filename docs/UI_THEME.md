# BIZMIND interface and usability review

The review covered the public landing page, account entry and verification, business selection and administration, Headquarters, CSV import, catalog, sales records, analytics, forecasting, analysis history, strategic reports, account settings, and provider controls.

| Area                       | Changes                                                                                                                                                                                                                                                                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry and account          | The landing and sign-in screens use a still from the actual Headquarters scene. Primary actions and the sign-in form are visible without scrolling on desktop. The form follows normal keyboard order.                                                                                                                                       |
| Business navigation        | The business overview banner pairs a BIZMIND wordmark with the **Open Headquarters** action. Workspace cards offer direct entry to Headquarters and separate business details. The current business appears above the page, and the sidebar highlights the current workspace section. Active and archived business views have labeled links. |
| Headquarters               | The office floor, file drop, agent inspector, run controls, and workspace panel share one visual system. The **Workspace** shortcut jumps to the results and data tabs.                                                                                                                                                                      |
| CSV review                 | Mapping, review, and import completion are visible steps. Running validation focuses the review. **Commit import** sits above the details when validation and permissions allow it.                                                                                                                                                          |
| Data, reports and settings | Shared action, focus, surface, table and form styles provide a consistent hierarchy. Tables use tabular numbers and alternating row backgrounds. Existing report print styles retain the report content and hide workspace navigation.                                                                                                       |

The theme uses a pine navigation shell, warm paper surfaces, mint accents, crisp borders, and a stepped pixel mark. Instrument Sans carries body text and headings. Monospace text is reserved for compact labels and the wordmark. Light, Dark, and System remain available under Appearance. The mobile layout wraps controls and preserves the full office viewport at phone widths.

The original Phaser scene supplies the public office preview in `public/images/office-preview.webp`. Design assets are served from the application. Business permissions, CSV validation, forecast calculations, provider budget controls, and the office simulation continue through the existing entry points.

## Verification

- The production build and TypeScript check passed. Targeted frontend lint passed.
- 121 Laravel, 10 MariaDB, and 22 office simulation tests passed.
- Chrome verified the landing page, sign-in, direct business selection, Headquarters navigation, dark appearance, and a 390 px phone layout.
- The custom CSV journey verified the new review focus and the complete upload-to-published-plan flow. The MVP browser journey covered the forecast, live queue activity, printable strategic plan, and invitation access.
- Additional Chrome checks covered two-factor sign-in, synthetic provider credential management, and archive, restore, and confirmed deletion on an isolated workspace.
- Visual verification was in Chrome. Other browser engines and screen readers remain unverified.
