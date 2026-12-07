// ============================================================================
// Payroll Preflight — Power BI Import Template
// ============================================================================
// Purpose
//   Load the Power BI-ready CSV into Power BI while preventing automatic
//   type coercion that would break critical columns:
//     - rule_code    "01"   must NOT become 1
//     - employee_id  "0007" must NOT become 7
//   Power Query may interpret numeric-looking strings as numbers when loading
//   a CSV, depending on the Power BI Desktop version and on the import path
//   used. This template forces text types on all string columns before any
//   other operation runs.
//
// Note on the Typed step
//   This query does not add an automatic conversion step. The Typed step is
//   the only place types are set, and it runs on the promoted headers before
//   any downstream operation. Whether Power Query's default behavior would
//   have coerced values differently depends on the Power BI Desktop version;
//   this template does not rely on that behavior either way.
//
// Usage
//   1. In Power BI Desktop: Home → Get data → Blank query → Advanced Editor
//   2. Paste this entire script.
//   3. Edit only the FilePath step below to point to your CSV.
//   4. Click Done, then Close & Apply.
//   5. Run the verification checklist in docs/powerbi-import.md.
//
// Only one column is intentionally numeric: audit_year (Int64).
// All other columns are forced to text to preserve leading zeros and codes.
// ============================================================================

let
    // ------------------------------------------------------------------
    // EDIT THE FilePath STEP ONLY: full Windows path to the exported CSV.
    // Use single backslashes. Example:
    //     FilePath = "C:\PayrollPreflight\payroll-preflight-powerbi.csv",
    // If your path contains spaces, keep the surrounding double quotes.
    // ------------------------------------------------------------------
    FilePath = "C:\PayrollPreflight\payroll-preflight-powerbi.csv",

    Source = Csv.Document(
        File.Contents(FilePath),
        [
            Delimiter = ",",
            Encoding = 65001,
            QuoteStyle = QuoteStyle.Csv
        ]
    ),

    // Promote first row as headers. No type inference at this step.
    Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),

    // Set types here, before any downstream operation.
    // audit_year is the only numeric column; every other column stays text
    // so that values like "01" and "0007" are preserved exactly as exported.
    Typed = Table.TransformColumnTypes(Promoted, {
        {"audit_id",           type text},
        {"audit_date",         type text},
        {"audit_year",         Int64.Type},
        {"pay_period_end",     type text},
        {"source_file",        type text},
        {"decision",           type text},
        {"severity",           type text},
        {"employee_id",        type text},
        {"employee_name",      type text},
        {"rule_code",          type text},
        {"rule_name",          type text},
        {"evidence",           type text},
        {"recommended_action", type text},
        {"resolution_status",  type text},
        {"approval_reference", type text},
        {"resolved_date",      type text},
        {"notes",              type text},
        {"employee_ids_all",   type text}
    })
in
    Typed
