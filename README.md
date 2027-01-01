# Payroll Preflight

> Pre-transfer payroll audit — flags risks before bank transfer and issues a
> clear, evidence-backed decision: **HOLD**, **REVIEW**, or **READY**.

Payroll Preflight is a browser-based pre-audit tool for payroll runs. It runs
deterministic rules against a payroll file, surfaces findings with evidence and
a recommended action, and produces a transfer decision. It is **not** an HRIS,
not an attendance system, and does not approve or execute payments.

---

## Current status (V1.0, in progress)

What is working today, verified by automated tests and manual checks:

- CSV and XLSX import (first sheet only).
- Eleven column aliases per field, so existing payroll exports work without
  renaming.
- Seven audit rules with stable rule codes `01`–`07`.
- A three-level transfer decision: `HOLD` / `REVIEW` / `READY`.
- A findings table with filters (All / Critical / Warning / Review) and search.
- An Excel audit report with three sheets:
  `Summary`, `Findings Log` (with `Rule Code` column), and `Audit Rules`.
- A CSV export for integration (five columns: severity, employee, rule,
  evidence, recommended_action).
- A row-level CSV export of the imported payroll.
- A "Copy review note" action.
- Synthetic demo data (13 rows, 12 unique employees, 9 findings, `HOLD`).
- **50 automated tests passing on Node.js 24**, run on every push via GitHub
  Actions.
- All processing happens in the browser. No files are uploaded to a server.

---

## Power BI export — status

A dedicated Power BI export module is implemented and covered by tests:

- `lib/powerbi-export.ts` produces a flat CSV with **18 columns**, one row per
  finding.
- `rule_code` and `employee_id` are exported as text (BOM + quoting) and stay
  text after import — verified manually in **Power BI Desktop** on Windows.
- Arabic text round-trips correctly.
- A Power Query template and import guide are provided in
  `docs/powerbi-import.pq` and `docs/powerbi-import.md`.

**The export is not yet exposed as a button in the web interface.** Until it
is, the CSV must be produced programmatically by calling the module. This is
the only remaining V1.0 UI gap for Power BI.

---

## The seven audit rules

Each rule has a stable code that appears in the Excel report and the Power BI
export. Rule codes do not change between releases.

| Code | Rule | Severity | Trigger |
|------|------|----------|---------|
| `01` | Duplicate employee ID | Critical | The same `employee_id` appears in more than one row. |
| `02` | Shared bank account | Warning | The same bank account is used by different employees. |
| `03` | Net pay mismatch | Critical | `net_pay` differs from `gross_pay − deductions` by more than SAR 1. |
| `04` | Non-positive net pay | Critical | `net_pay` is zero or negative. |
| `05` | Period variance | Warning / Review | Net pay moves ≥ 35% versus the prior period. A documented reason downgrades severity to Review; it is not auto-cleared. |
| `06` | Post-termination payment | Critical | A positive net pay is issued to an employee whose status is `Terminated` / `Inactive` / `Separated`, or whose termination date is on or before `pay_period_end`. |
| `07` | Missing bank account | Review | No bank account is provided. |

Rules are deterministic. There is no hidden score, no AI prediction, no
unexplainable output. Every finding carries an evidence string and a
recommended action.

---

## Decision logic

- **Any Critical finding** → `HOLD`.
- **Warnings or Reviews only** → `REVIEW`.
- **No findings** → `READY`.

`READY` does **not** mean "approved for transfer". The tool issues a
recommendation. Final approval is always a human decision.

---

## Privacy

- All processing happens in the browser.
- No files are uploaded to a server, an LLM, or an analytics service.
- No payroll data is stored in any database.
- No API keys are required.
- Demos and tests use synthetic data only. Real employee names, IBANs, and
  salaries are never included in the repository.

---

## How to run locally

Requirements: **Node.js 24** (type stripping enabled by default).

```bash
npm install
npm run dev        # start the app
npm test           # run the 50 tests
```

The test suite runs automatically on every push to `main` via GitHub Actions
(`.github/workflows/test.yml`).

---

## Repository layout

```
app/                     Next.js application (UI)
lib/
  payroll-audit.ts       Parser, demo data, rules engine, decision
  rules-catalog.ts       Stable rule codes, Arabic/English names, messages
  excel-report.ts        Three-sheet Excel audit report
  powerbi-export.ts      Power BI-ready flat CSV (18 columns)
tests/
  payroll-audit.test.mjs
  rules-catalog.test.mjs
  regression-lock.test.mjs   Locks demo results and rule codes
  excel-report.test.mjs
  powerbi-export.test.mjs
docs/
  powerbi-import.pq      Power Query template (forces text types first)
  powerbi-import.md      Import guide + verification checklist
```

---

## What is **not** in V1.0

These are out of scope for V1.0. They are documented here so the boundary is
explicit:

- Overtime, Retro pay, Outsource roster, Commencements reconciliation.
- GOSI reconciliation and WPS/Sarie validation.
- End-of-service (EOS) calculator.
- Multi-period trend analysis.
- Quick pay and off-cycle payments.
- AI features, RAG, MCP integrations, remote policy control.
- HRIS, attendance, leave, or recruitment functionality.
- The Power BI export button in the UI (module exists, UI is pending).

Each of the above requires a data contract (column names, sources) and tests
before implementation. None is included in this repository yet.

---

## Future direction (V2.0)

A V2.0 architectural design exists that separates a **local payroll data plane**
(all payroll processing stays in the browser) from a **remote policy control
plane** (RAG over Saudi labor regulations, executive summaries). Key properties
of that design:

- Only rule codes (e.g. `NEGATIVE_NET`) and the file-level decision would leave
  the browser. No employee rows, no IBANs, no amounts, no free text.
- RAG explains a decision; it never changes it.
- AI cannot grant `APPROVED_FOR_TRANSFER`. That remains a human-only action.

**None of V2.0 is implemented.** V1.0 is a fully offline, deterministic,
browser-only tool. V2.0 is a design document, not code, and will not begin
until V1.0 is published and validated.

---

## Disclaimer

This tool supports payroll review. It does **not** replace the payroll owner's
approval, does not execute transfers, and does not constitute legal advice.
Company policies and statutory rules must be verified by a human before any
payroll is released.

---

## License

MIT.
