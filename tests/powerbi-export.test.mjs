// tests/powerbi-export.test.mjs
// ============================================================================
// P2.2 — Power BI Export Tests (18 checks)
// ----------------------------------------------------------------------------
// يغطي: بنية الأعمدة، قراءة CSV بعد التصدير (round-trip)، تنقيح evidence،
// استنباط employee_name، فترة الملف، الحالات الحدّية (بلا findings، تاريخ
// غير صالح، فترة مزدوجة)، وتطابق طابع اسم الملف مع audit_id.
//
// كل البيانات وهمية: DEMO_ROWS من payroll-audit.ts + صفوف مُصطنعة في هذا
// الملف. لا أسماء أو IBAN حقيقية.
//
// المتطلب: Node.js 22.18+ أو 24 (type stripping).
// ============================================================================

import assert from "node:assert/strict";
import test from "node:test";

import { analyzePayroll, DEMO_ROWS } from "../lib/payroll-audit.ts";
import {
  buildPowerBiRows,
  exportPowerBiCsv,
  POWERBI_HEADERS,
  powerBiRowsToCsv,
} from "../lib/powerbi-export.ts";

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
// التاريخ محلي (بدون Z) ليكون deterministic على أي آلة:
// getFullYear/Month/Date/Hours/Minutes/Seconds تُرجع القيم نفسها دائماً.
const FIXED_DATE = new Date(2026, 6, 20, 9, 30, 45); // 2026-07-20 09:30:45 local
const FIXED_STAMP = "20260720-093045";
const FIXED_AUDIT_ID = "PP-" + FIXED_STAMP;
const FIXED_FILENAME = "payroll-preflight-powerbi-" + FIXED_STAMP + ".csv";

const EXPECTED_CODE_SEQUENCE = [
  "01", "03", "04", "03", "06", "02", "05", "05", "07",
];

function parseCsv(text) {
  let source = text;
  let hasBom = false;
  if (source.charCodeAt(0) === 0xfeff) {
    hasBom = true;
    source = source.slice(1);
  }
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (quoted) {
      if (c === '"' && next === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (c === '"') {
        quoted = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"') {
      quoted = true;
      i += 1;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }
    if (c === "\r" && next === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 2;
      continue;
    }
    if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
      continue;
    }
    field += c;
    i += 1;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return { hasBom, rows };
}

function headerIndex(headers, name) {
  const idx = headers.indexOf(name);
  if (idx < 0) throw new Error("Missing column: " + name);
  return idx;
}

function makeRow(overrides = {}) {
  return {
    sourceIndex: 1,
    employeeId: "E-1",
    employeeName: "Employee One",
    bankAccount: "SA-1",
    grossPay: 10000,
    deductions: 1000,
    netPay: 9000,
    previousNetPay: 9000,
    status: "Active",
    terminationDate: "",
    payPeriodEnd: "2026-07-31",
    ...overrides,
  };
}

function makeFinding(overrides = {}) {
  return {
    id: "t",
    severity: "Warning",
    ruleCode: "01",
    employeeIds: ["E-1"],
    employee: "Employee One · E-1",
    rule: "Duplicate employee ID",
    evidence: "stub",
    action: "stub",
    ...overrides,
  };
}

function makeAnalysis(findings, decision = "REVIEW") {
  const counts = { Critical: 0, Warning: 0, Review: 0 };
  for (const f of findings) counts[f.severity] += 1;
  return {
    findings,
    counts,
    uniqueEmployees: findings.length,
    flaggedEmployees: findings.length,
    totalNet: 0,
    decision,
  };
}

// ============================================================================
// Structure (2 tests)
// ============================================================================
test("P2.2: buildPowerBiRows emits exactly 18 columns in the expected order", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const rows = buildPowerBiRows({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "payroll-preflight-sample.csv",
    generatedAt: FIXED_DATE,
  });
  assert.equal(rows.length, analysis.findings.length);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row), [...POWERBI_HEADERS]);
    assert.equal(Object.keys(row).length, 18);
  }
});

test("P2.2: employee_id is the first employeeIds entry; employee_ids_all joins all", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const rows = buildPowerBiRows({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const dup = rows.find((r) => r.rule_code === "01");
  assert.equal(dup.employee_id, "EMP-1007");
  assert.equal(dup.employee_ids_all, "EMP-1007");

  const shared = rows.find((r) => r.rule_code === "02");
  assert.equal(shared.employee_id, "EMP-1005");
  assert.equal(shared.employee_ids_all, "EMP-1005; EMP-1006");
});

// ============================================================================
// Round-trip (6 tests)
// ============================================================================
test("P2.2: exported CSV starts with UTF-8 BOM", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const { csv } = exportPowerBiCsv({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  assert.equal(csv.charCodeAt(0), 0xfeff);
});

test("P2.2: rule_code round-trips as a 2-digit string, never as a number", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const { csv } = exportPowerBiCsv({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const parsed = parseCsv(csv);
  assert.equal(parsed.hasBom, true);
  const codeIdx = headerIndex(parsed.rows[0], "rule_code");
  for (let i = 1; i < parsed.rows.length; i += 1) {
    const code = parsed.rows[i][codeIdx];
    assert.equal(typeof code, "string");
    assert.match(code, /^\d{2}$/);
  }
});

test("P2.2: rule_code sequence after round-trip matches the expected order", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const { csv } = exportPowerBiCsv({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const parsed = parseCsv(csv);
  const codeIdx = headerIndex(parsed.rows[0], "rule_code");
  const codes = parsed.rows.slice(1).map((r) => r[codeIdx]);
  assert.deepEqual(codes, EXPECTED_CODE_SEQUENCE);
});

test("P2.2: leading-zero employee id '0007' survives round-trip unchanged", () => {
  const rows = [makeRow({ employeeId: "0007", employeeName: "Zed" })];
  const analysis = makeAnalysis([
    makeFinding({ ruleCode: "01", employeeIds: ["0007"], employee: "Zed · 0007" }),
  ]);
  const { csv } = exportPowerBiCsv({
    rows,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const parsed = parseCsv(csv);
  const idIdx = headerIndex(parsed.rows[0], "employee_id");
  const allIdx = headerIndex(parsed.rows[0], "employee_ids_all");
  assert.equal(parsed.rows[1][idIdx], "0007");
  assert.equal(parsed.rows[1][allIdx], "0007");
});

test("P2.2: Arabic text in evidence/action survives round-trip", () => {
  const rows = [makeRow({ employeeId: "E-AR", employeeName: "موظف" })];
  const analysis = makeAnalysis([
    makeFinding({
      severity: "Review",
      ruleCode: "07",
      employeeIds: ["E-AR"],
      employee: "موظف · E-AR",
      rule: "Missing bank account",
      evidence: "لا يوجد حساب بنكي مسجل للتحويل",
      action: "أكمل بيانات الحساب البنكي قبل الصرف",
    }),
  ]);
  const { csv } = exportPowerBiCsv({
    rows,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const parsed = parseCsv(csv);
  const evIdx = headerIndex(parsed.rows[0], "evidence");
  const actIdx = headerIndex(parsed.rows[0], "recommended_action");
  assert.equal(parsed.rows[1][evIdx], "لا يوجد حساب بنكي مسجل للتحويل");
  assert.equal(parsed.rows[1][actIdx], "أكمل بيانات الحساب البنكي قبل الصرف");
});

test("P2.2: commas, escaped double-quotes, and embedded newlines survive serialization", () => {
  const row = {
    audit_id: "PP-X",
    audit_date: "2026-07-20T09:30:45",
    audit_year: 2026,
    pay_period_end: "2026-07-31",
    source_file: "x.csv",
    decision: "REVIEW",
    severity: "Warning",
    employee_id: "E-SP",
    employee_name: "علي, محمد",
    rule_code: "01",
    rule_name: "Duplicate employee ID",
    evidence: 'He said "hi" and left',
    recommended_action: "Fix",
    resolution_status: "Open",
    approval_reference: "",
    resolved_date: "",
    notes: "Line 1\nLine 2",
    employee_ids_all: "E-SP",
  };
  const csv = powerBiRowsToCsv([row]);
  const parsed = parseCsv(csv);
  assert.equal(parsed.rows.length, 2);
  const headers = parsed.rows[0];
  const data = parsed.rows[1];
  assert.equal(data[headerIndex(headers, "employee_name")], "علي, محمد");
  assert.equal(data[headerIndex(headers, "evidence")], 'He said "hi" and left');
  assert.equal(data[headerIndex(headers, "notes")], "Line 1\nLine 2");
});

// ============================================================================
// Behavior (10 tests)
// ============================================================================
test("P2.2: rule 02 evidence is sanitized (count only, no bank account)", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const rows = buildPowerBiRows({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const shared = rows.find((r) => r.rule_code === "02");
  assert.ok(shared);
  assert.equal(shared.evidence, "Shared bank account used by 2 employees");
  assert.ok(!shared.evidence.includes("SA-"));
  assert.ok(!shared.evidence.includes("1105"));
});

test("P2.2: rule 05 evidence is sanitized (fixed text, no variance reason)", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const rows = buildPowerBiRows({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const variance = rows.filter((r) => r.rule_code === "05");
  assert.ok(variance.length > 0);
  for (const row of variance) {
    assert.equal(row.evidence, "Payroll variance vs prior period flagged for review");
    assert.ok(!row.evidence.includes("Annual"));
    assert.ok(!row.evidence.includes("%"));
  }
});

test("P2.2: employee_name resolves from the first employee id in the source rows", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const rows = buildPowerBiRows({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const mismatch = rows.find(
    (r) => r.rule_code === "03" && r.employee_id === "EMP-1008",
  );
  assert.ok(mismatch);
  assert.equal(mismatch.employee_name, "Yousef Saleh");
});

test("P2.2: employee_name is empty when source rows disagree on the name", () => {
  const conflictRows = [
    makeRow({ sourceIndex: 1, employeeId: "E-C", employeeName: "Ali", bankAccount: "SA-1" }),
    makeRow({ sourceIndex: 2, employeeId: "E-C", employeeName: "Ali Mohammed", bankAccount: "SA-2" }),
  ];
  const analysis = analyzePayroll(conflictRows);
  const rows = buildPowerBiRows({
    rows: conflictRows,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  const row = rows.find((r) => r.employee_id === "E-C");
  assert.ok(row);
  assert.equal(row.employee_name, "");
});

test("P2.2: pay_period_end propagates the single uniform period", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const rows = buildPowerBiRows({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  for (const row of rows) {
    assert.equal(row.pay_period_end, "2026-07-31");
  }
});

test("P2.2: pay_period_end is empty when any row has an empty period", () => {
  const altered = DEMO_ROWS.map((row, i) =>
    i === 0 ? { ...row, payPeriodEnd: "" } : row,
  );
  const analysis = analyzePayroll(altered);
  const rows = buildPowerBiRows({
    rows: altered,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  for (const row of rows) {
    assert.equal(row.pay_period_end, "");
  }
});

test("P2.2: pay_period_end is empty on an invalid calendar date (2026-02-30)", () => {
  const altered = DEMO_ROWS.map((row, i) =>
    i === 0 ? { ...row, payPeriodEnd: "2026-02-30" } : row,
  );
  const analysis = analyzePayroll(altered);
  const rows = buildPowerBiRows({
    rows: altered,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  for (const row of rows) {
    assert.equal(row.pay_period_end, "");
  }
});

test("P2.2: pay_period_end is empty when the same employee spans two periods", () => {
  const mixed = [
    makeRow({ sourceIndex: 1, employeeId: "E-M", employeeName: "X", bankAccount: "SA-1", payPeriodEnd: "2026-07-31" }),
    makeRow({ sourceIndex: 2, employeeId: "E-M", employeeName: "X", bankAccount: "SA-2", payPeriodEnd: "2026-08-31" }),
  ];
  const analysis = analyzePayroll(mixed);
  const rows = buildPowerBiRows({
    rows: mixed,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  assert.ok(rows.length > 0, "mixed rows should still produce a finding");
  for (const row of rows) {
    assert.equal(row.pay_period_end, "");
  }
});

test("P2.2: zero findings produce a header-only CSV", () => {
  const clean = [makeRow({ employeeId: "E-CLEAN", employeeName: "Clean", bankAccount: "SA-1" })];
  const analysis = analyzePayroll(clean);
  assert.equal(analysis.findings.length, 0);
  const result = exportPowerBiCsv({
    rows: clean,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  assert.equal(result.rowCount, 0);
  const parsed = parseCsv(result.csv);
  assert.equal(parsed.rows.length, 1);
  assert.deepEqual(parsed.rows[0], [...POWERBI_HEADERS]);
});

test("P2.2: fileName timestamp matches the audit_id timestamp", () => {
  const analysis = analyzePayroll(DEMO_ROWS);
  const result = exportPowerBiCsv({
    rows: DEMO_ROWS,
    analysis,
    sourceFile: "x.csv",
    generatedAt: FIXED_DATE,
  });
  assert.equal(result.fileName, FIXED_FILENAME);
  const parsed = parseCsv(result.csv);
  const auditIdIdx = headerIndex(parsed.rows[0], "audit_id");
  for (const dataRow of parsed.rows.slice(1)) {
    assert.equal(dataRow[auditIdIdx], FIXED_AUDIT_ID);
  }
});
