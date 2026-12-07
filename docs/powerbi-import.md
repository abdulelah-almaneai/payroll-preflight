# Power BI Import Guide — Payroll Preflight

This guide explains how to load the **Power BI-ready CSV** exported by
Payroll Preflight into Power BI Desktop **without losing leading zeros**
in `rule_code` (`"01"` … `"07"`) and `employee_id` (`"0007"`).

---

## Current status of the export

The export button is **not yet wired into the application UI**. Until it is,
the CSV is produced by the export module (`lib/powerbi-export.ts`) and is
available to callers that invoke it. This guide assumes you already have a
CSV file named `payroll-preflight-powerbi-<stamp>.csv`, or that you are
using the synthetic sample described below.

To follow this guide end-to-end **before** the UI button exists, start with
the synthetic file:

1. Copy the block titled **`synthetic-check.csv`** below into a new text file.
2. Save it as `synthetic-check.csv` with **UTF-8** encoding (no BOM required,
   but BOM is accepted).
3. Import this file using Method A or Method B.
4. Run the verification checklist.

This uses fully synthetic data — no real payroll, no real bank accounts.

---

## The problem

Power BI Desktop may convert numeric-looking text to numbers when loading a
CSV, depending on the version and on the import path used. That can turn:

| As exported | May appear as |
|-------------|----------------|
| `"01"`      | `1`            |
| `"0007"`    | `7`            |

If that happens:

- `rule_code` filters like `= "01"` miss every row.
- Joins against a rule dimension table fail.
- `employee_id = "0007"` will not match HR records that store the ID as `"0007"`.

The export writes a **UTF-8 BOM** and wraps every field in double quotes.
Those measures help, but **do not guarantee** consistent behavior across all
Power BI Desktop versions and import paths. The template and the manual
steps below make the outcome deterministic.

---

## What is in the CSV

18 columns, one row per finding:

| # | Column | Type | Notes |
|---|--------|------|-------|
| 1 | `audit_id` | text | e.g. `PP-20260720-093045` |
| 2 | `audit_date` | text (ISO 8601) | local time |
| 3 | `audit_year` | number | the only numeric column |
| 4 | `pay_period_end` | text | `YYYY-MM-DD` or empty |
| 5 | `source_file` | text | |
| 6 | `decision` | text | `HOLD` / `REVIEW` / `READY` |
| 7 | `severity` | text | `Critical` / `Warning` / `Review` |
| 8 | `employee_id` | **text** | may contain leading zeros |
| 9 | `employee_name` | text | empty on name conflict |
| 10 | `rule_code` | **text** | `"01"` … `"07"` |
| 11 | `rule_name` | text | |
| 12 | `evidence` | text | sanitized for rules 02 and 05 |
| 13 | `recommended_action` | text | |
| 14 | `resolution_status` | text | defaults to `Open` |
| 15 | `approval_reference` | text | |
| 16 | `resolved_date` | text | |
| 17 | `notes` | text | |
| 18 | `employee_ids_all` | text | semicolon-separated |

---

## Synthetic sample — `synthetic-check.csv`

Save the block below as `synthetic-check.csv` in **UTF-8**. It contains
Arabic text, a `rule_code` of `"01"`, and an `employee_id` of `"0007"` so
you can verify all three at once.

```
audit_id,audit_date,audit_year,pay_period_end,source_file,decision,severity,employee_id,employee_name,rule_code,rule_name,evidence,recommended_action,resolution_status,approval_reference,resolved_date,notes,employee_ids_all
"PP-20260720-093045","2026-07-20T09:30:45","2026","2026-07-31","synthetic-check.csv","HOLD","Warning","0007","موظف تجريبي","01","Duplicate employee ID","2 payroll rows use the same employee ID","Confirm the valid row and remove the duplicate","Open","","","ملاحظة عربية للاختبار","0007"
```

This file has no real salary amounts, no real bank accounts, and no real
employee identifiers.

---

## Method A — Use the Power Query template (recommended)

1. Save `docs/powerbi-import.pq` to disk (or keep it open for copy/paste).
2. Open **Power BI Desktop**.
3. **Home → Get data → Blank query**.
4. **Home → Advanced Editor**.
5. Delete the placeholder text and paste the **entire** content of
   `powerbi-import.pq`.
6. **Edit the `FilePath` step only** to point to your CSV. Example:

   ```
   FilePath = "C:\PayrollPreflight\payroll-preflight-powerbi.csv",
   ```

   Use **single backslashes**. If your path contains spaces, keep the
   surrounding double quotes.

7. Click **Done**, then **Close & Apply**.
8. Run the "Verification checklist" below.

---

## Method B — Manual import (no template)

Use this if you prefer not to use a script, or if Method A is blocked by
policy.

1. **Home → Get data → Text/CSV**.
2. Select your CSV file (e.g. `synthetic-check.csv`).
3. In the preview dialog, before clicking anything:
   - Set **File Origin** to **65001: Unicode (UTF-8)** if it is not already
     selected.
   - Set **Delimiter** to `Comma`.
   - Open **Data Type Detection** and select **Do not detect data types**.
     This prevents Power BI from inferring numbers before you control the
     types.
4. Click **Transform Data** (do **not** click Load).
5. In the Power Query Editor, inspect the **Applied Steps** panel on the
   right:
   - If Power BI added a **`Changed Type`** step during import, **delete it
     first** (click the X next to the step). That step is what may have
     converted `"01"` to `1` and `"0007"` to `7`.
   - Do this before setting any types manually, so you start from the raw
     text values as they appear in the file.
6. Set the types explicitly:
   - **`rule_code`** → **Text**
   - **`employee_id`** → **Text**
   - **`employee_ids_all`** → **Text**
   - All other text columns (`audit_id`, `audit_date`, `pay_period_end`,
     `source_file`, `decision`, `severity`, `employee_name`, `rule_name`,
     `evidence`, `recommended_action`, `resolution_status`,
     `approval_reference`, `resolved_date`, `notes`) → **Text**
   - **`audit_year`** → **Whole Number** (the only numeric column)
7. **Home → Close & Apply**.

---

## Verification checklist

Run these steps after importing `synthetic-check.csv`. Each step checks one
specific property. Passing all five means the **import test on this sample
succeeded** — it does not by itself guarantee that every future import in
every environment will behave identically.

- [ ] **1. `rule_code` displays `01`, not `1`.**
      In the Data view, click the `rule_code` column. The value must read
      `01`. If it reads `1`, the column was loaded as a number — re-run
      Method A, or, in Method B, delete the auto `Changed Type` step and
      re-apply text type.

- [ ] **2. `employee_id` displays `0007`, not `7`.**
      Same check on `employee_id`. Three leading zeros must be visible.

- [ ] **3. Column types are correct.**
      In Power Query Editor, header icons must show:
      - `rule_code`, `employee_id`, `employee_ids_all` → `ABC` (text)
      - `audit_year` → `123` (whole number)
      - all other columns → `ABC`

- [ ] **4. Filter on `rule_code = "01"` returns the row.**
      Add a Table visual with `rule_code` and `employee_id`. Add a filter:
      `rule_code is "01"`. Expected: exactly one row. If the filter returns
      zero rows, the column is still numeric.

- [ ] **5. Arabic text renders correctly.**
      The `employee_name` value must display `موظف تجريبي` and `notes` must
      display `ملاحظة عربية للاختبار`. If they appear as `????` or mojibake,
      the file was not read as UTF-8 — re-import with **File Origin =
      65001: Unicode (UTF-8)**.

If all five pass on the synthetic sample, the import path used in this guide
is confirmed for that sample in your Power BI Desktop version.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `rule_code = 1` in Data view | Column loaded as number | Method A, or Method B step 5 (delete `Changed Type`) then step 6 |
| `employee_id = 7` | Same | Same |
| Arabic text shows `????` | Encoding not set to UTF-8 | Method A uses `Encoding = 65001`; Method B step 3 sets File Origin to UTF-8 |
| `FilePath` error in Method A | Wrong path, or file not saved yet | Save the CSV first, copy its full path into the `FilePath` step |
| Empty `pay_period_end` for every row | Source file has mixed or missing periods | By design — see `lib/powerbi-export.ts` |
| `Changed Type` reappears after every refresh | Power Query re-detects on reload | Use Method A (template sets types explicitly, no detection step) |

---

## What this guide does **not** cover

- Building reports or visuals on top of the dataset.
- Scheduling automatic refresh (out of scope for V1.0).
- Importing GOSI or outsource data — those columns are not exported yet.
- Confirming behavior across Power BI versions other than the one you tested.

For the CSV schema itself, see `lib/powerbi-export.ts` and
`tests/powerbi-export.test.mjs`.
