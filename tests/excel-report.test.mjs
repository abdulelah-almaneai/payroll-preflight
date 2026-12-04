import assert from "node:assert/strict";
import test from "node:test";

import readXlsxFile from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";

import { buildExcelAuditReport } from "../lib/excel-report.ts";
import { analyzePayroll, DEMO_ROWS } from "../lib/payroll-audit.ts";

const generatedAt = new Date("2026-07-20T09:30:45.000Z");
const AUDIT_RULE_COUNT = 7;

// P1.3: "Rule Code" column was inserted before "Rule" in the Findings Log.
// This shifted Assigned To, Resolution Status, Approval Reference (and all later
// columns) by +1. These constants make that shift explicit and readable.
const FINDINGS_HEADER_COUNT = 19;   // was 18 before P1.3
const RULE_CODE_INDEX = 9;          // new column, directly before "Rule"
const RULE_INDEX = 10;              // was 9 before P1.3
const RESOLUTION_STATUS_INDEX = 14; // was 13 before P1.3
const APPROVAL_REFERENCE_INDEX = 16; // was 15 before P1.3

// analyzePayroll sorts findings Critical → Warning → Review; this is the
// stable order in which DEMO_ROWS produce findings. Locked here as a
// regression guard for the Rule Code column.
const EXPECTED_RULE_CODE_SEQUENCE = [
  "01", // Critical — Duplicate employee ID (EMP-1007)
  "03", // Critical — Net pay mismatch (EMP-1008)
  "04", // Critical — Non-positive net pay (EMP-1009)
  "03", // Critical — Net pay mismatch (EMP-1009)
  "06", // Critical — Post-termination payment (EMP-1011)
  "02", // Warning  — Shared bank account (EMP-1005 + EMP-1006)
  "05", // Warning  — Unexplained payroll variance (EMP-1009)
  "05", // Review   — Documented payroll variance (EMP-1010)
  "07", // Review   — Missing bank account (EMP-1012)
];

test("Excel audit report contains summary, annual findings log, and audit rules", async () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const report = buildExcelAuditReport({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "payroll-preflight-sample.xlsx",
    generatedAt,
  });

  assert.equal(report.fileName, "payroll-preflight-audit-2026-07-31.xlsx");
  assert.equal(report.sheets.length, 3);
  assert.deepEqual(report.sheets.map((sheet) => sheet.sheet), ["Summary", "Findings Log", "Audit Rules"]);
  assert.deepEqual(report.sheets.map((sheet) => sheet.zoomScale), [0.95, 0.75, 0.9]);
  assert.ok(report.sheets.every((sheet) => sheet.zoomScale >= 0.1 && sheet.zoomScale <= 4));

  const buffer = await writeExcelFile(report.sheets).toBuffer();
  assert.ok(buffer.byteLength > 5_000);

  const workbook = await readXlsxFile(buffer, { trim: false });
  const summary = workbook.find(({ sheet }) => sheet === "Summary")?.data;
  const findings = workbook.find(({ sheet }) => sheet === "Findings Log")?.data;
  const rules = workbook.find(({ sheet }) => sheet === "Audit Rules")?.data;

  assert.ok(summary);
  assert.ok(findings);
  assert.ok(rules);

  assert.equal(summary[0][0], "Payroll Preflight Audit Report");
  assert.ok(summary.flat().includes("HOLD"));
  assert.ok(summary.flat().includes(144250));

  assert.equal(findings[0][0], "Audit ID");
  assert.equal(findings[0].length, FINDINGS_HEADER_COUNT);
  assert.equal(findings[0][RESOLUTION_STATUS_INDEX], "Resolution Status");
  assert.equal(findings[0][APPROVAL_REFERENCE_INDEX], "Approval Reference");
  assert.equal(findings.length, analysis.findings.length + 1);
  assert.ok(findings.slice(1).every((row) => row[RESOLUTION_STATUS_INDEX] === "Open"));
  assert.ok(findings.slice(1).some((row) => row[6] === "Critical"));

  assert.equal(rules.length, AUDIT_RULE_COUNT + 1);
  assert.equal(rules[0][0], "Rule Number");
});

test("Findings Log includes stable Rule Code column directly before Rule", async () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const report = buildExcelAuditReport({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "payroll-preflight-sample.xlsx",
    generatedAt,
  });

  const buffer = await writeExcelFile(report.sheets).toBuffer();
  const workbook = await readXlsxFile(buffer, { trim: false });
  const findings = workbook.find(({ sheet }) => sheet === "Findings Log")?.data;

  assert.ok(findings, "Findings Log sheet is missing");

  // --- Header assertions ---
  assert.equal(findings[0][RULE_CODE_INDEX], "Rule Code");
  assert.equal(findings[0][RULE_INDEX], "Rule");
  // Rule Code must sit immediately before Rule, and after Employee.
  assert.equal(findings[0][RULE_CODE_INDEX - 1], "Employee");
  assert.equal(findings[0][RULE_INDEX + 1], "Evidence");

  // --- Data assertions ---
  const dataRows = findings.slice(1);
  assert.equal(dataRows.length, analysis.findings.length);

  const actualCodes = dataRows.map((row) => row[RULE_CODE_INDEX]);
  assert.deepEqual(
    actualCodes,
    EXPECTED_RULE_CODE_SEQUENCE,
    "Rule Code column must preserve the deterministic order of findings",
  );

  // Every code must be a 2-digit string (protects against Excel auto-converting
  // "01" to a number 1, which would silently break Power BI joins later).
  for (const code of actualCodes) {
    assert.equal(typeof code, "string", `rule code must be a string, got ${typeof code}`);
    assert.match(code, /^\d{2}$/, `rule code must match /^\\d{2}$/, got "${code}"`);
  }

  // Rule name and Rule Code must agree for every row.
  const codeToName = {
    "01": "Duplicate employee ID",
    "02": "Shared bank account",
    "03": "Net pay mismatch",
    "04": "Non-positive net pay",
    "05": null, // has two valid display names (documented / unexplained)
    "06": "Post-termination payment",
    "07": "Missing bank account",
  };

  for (const row of dataRows) {
    const code = row[RULE_CODE_INDEX];
    const ruleName = row[RULE_INDEX];
    assert.ok(code in codeToName, `unexpected rule code: ${code}`);
    const expectedName = codeToName[code];
    if (expectedName !== null) {
      assert.equal(ruleName, expectedName, `rule name mismatch for code ${code}`);
    } else {
      assert.ok(
        ruleName === "Documented payroll variance" || ruleName === "Unexplained payroll variance",
        `rule 05 has unexpected name: ${ruleName}`,
      );
    }
  }
});
