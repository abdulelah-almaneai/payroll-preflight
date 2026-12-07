// lib/powerbi-export.ts
// ============================================================================
// P2.1 — Power BI Export (flat, one row per finding)
// ----------------------------------------------------------------------------
// ملف CSV مسطح (18 عموداً) جاهز للاستيراد في Power BI أو Excel.
// التصديرات الحالية (CSV للملاحظات، تقرير Excel) لا تُمَس — هذا مسار مستقل.
//
// قرارات التصميم الرئيسية:
//   * BOM + quoting لكل الحقول → UTF-8 واضح وحدود صارمة بين الأعمدة.
//   * rule_code يُصدَّر دائماً كنص "01" (لا 1) بفضل التنصيص + قالب Power
//     Query المرفق في P2.4 الذي يفرض النوع النصي أولاً.
//   * pay_period_end على مستوى الملف: يُصدَّر فقط إذا كانت كل صفوف المصدر
//     تحمل نفس التاريخ الصالح فعلياً. أي غياب، أو اختلاف، أو تاريخ غير
//     صالح (مثل 2026-02-30) → الحقل فارغ لكل الملاحظات (بدون افتراضي).
//   * employee_name يُستنبط من صفوف المصدر عبر employee_id. إذا لم يوجد اسم
//     واضح واحد (غياب، أو أكثر من اسم مختلف، أو الاسم = المعرّف نفسه) → "".
//     لا نستخدم finding.employee لأنّه نص عرض قد يجمع أكثر من اسم.
//   * evidence للقواعد 02 و05 يُنقَّح: لا رقم حساب، لا سبب حر.
//   * الزمن محلي (بنفس تنسيق excel-report.ts) للاتساق في التنسيق فقط. لا
//     نفترض أن audit_id يتطابق بين تصدير Power BI وتقرير Excel إذا وقعا في
//     وقتين مختلفين؛ كل ملف يحمل طابع زمنه الفعلي.
// ============================================================================

import type { Finding, PayrollRow, Severity } from "./payroll-audit";

type AuditAnalysis = {
  findings: Finding[];
  counts: Record<Severity, number>;
  uniqueEmployees: number;
  flaggedEmployees: number;
  totalNet: number;
  decision: "HOLD" | "REVIEW" | "READY";
};

export type ExportInput = {
  rows: PayrollRow[];
  analysis: AuditAnalysis;
  sourceFile: string;
  generatedAt?: Date;
};

export const POWERBI_HEADERS = [
  "audit_id",
  "audit_date",
  "audit_year",
  "pay_period_end",
  "source_file",
  "decision",
  "severity",
  "employee_id",
  "employee_name",
  "rule_code",
  "rule_name",
  "evidence",
  "recommended_action",
  "resolution_status",
  "approval_reference",
  "resolved_date",
  "notes",
  "employee_ids_all",
] as const;

export type PowerBiColumn = typeof POWERBI_HEADERS[number];
export type PowerBiRow = Record<PowerBiColumn, string | number>;

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

function two(n: number): string {
  return String(n).padStart(2, "0");
}

function buildAuditId(d: Date): string {
  return (
    "PP-" +
    d.getFullYear() +
    two(d.getMonth() + 1) +
    two(d.getDate()) +
    "-" +
    two(d.getHours()) +
    two(d.getMinutes()) +
    two(d.getSeconds())
  );
}

function buildAuditDate(d: Date): string {
  return (
    d.getFullYear() +
    "-" +
    two(d.getMonth() + 1) +
    "-" +
    two(d.getDate()) +
    "T" +
    two(d.getHours()) +
    ":" +
    two(d.getMinutes()) +
    ":" +
    two(d.getSeconds())
  );
}

function buildFileStamp(d: Date): string {
  return (
    d.getFullYear() +
    two(d.getMonth() + 1) +
    two(d.getDate()) +
    "-" +
    two(d.getHours()) +
    two(d.getMinutes()) +
    two(d.getSeconds())
  );
}

/**
 * يتحقق أن النص تاريخ ISO حقيقي (YYYY-MM-DD)، وليس مجرد مطابقة شكلية.
 * مثال مرفوض: "2026-02-30" (فبراير لا يحوي 30 يوماً).
 * المنطق: نبني Date.UTC ونقارن المكوّنات؛ إن اختلفت (لأن Date عدّل اليوم
 * تلقائياً)، فالتاريخ غير صالح.
 */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * فترة الملف — قيمة واحدة تُطبَّق على كل الملاحظات أو تُترك فارغة للجميع.
 * نفحص كل صف بعد trim بدون filter(Boolean): أي صف بلا فترة يُبطل الفترة
 * للملف كله (بدون افتراضي، بدون ربط بمعرّف الموظف).
 */
export function deriveFilePeriod(rows: PayrollRow[]): string {
  if (rows.length === 0) return "";
  const trimmed = rows.map((row) => row.payPeriodEnd.trim());
  if (trimmed.some((value) => value === "")) return "";
  if (trimmed.some((value) => !isValidIsoDate(value))) return "";
  const first = trimmed[0];
  if (trimmed.some((value) => value !== first)) return "";
  return first;
}

/**
 * اسم الموظف من صفوف المصدر — بناءً على employee_id فقط.
 * يُرجع "" إذا:
 *   - لا يوجد معرّف
 *   - لا صف مطابق
 *   - كل الأسماء فارغة
 *   - الاسم يطابق المعرّف نفسه (fallback من parsePayrollTable)
 *   - أكثر من اسم مختلف لنفس المعرّف (غموض)
 * لا يعتمد على finding.employee (نص عرض، قد يجمع عدة أسماء).
 */
export function resolveEmployeeName(employeeId: string, rows: PayrollRow[]): string {
  if (!employeeId) return "";
  const matches = rows.filter((row) => row.employeeId === employeeId);
  if (matches.length === 0) return "";
  const names = [
    ...new Set(
      matches
        .map((row) => row.employeeName.trim())
        .filter((name) => name !== "" && name !== employeeId),
    ),
  ];
  if (names.length !== 1) return "";
  return names[0];
}

/**
 * تنقيح evidence:
 *   - القاعدة 02 (حساب مشترك): لا رقم حساب، لا أسماء — فقط العدد.
 *   - القاعدة 05 (تباين): لا سبب حر، لا نسبة — نص ثابت.
 *   - باقي القواعد: تمرير كما هي.
 */
export function sanitizeEvidence(finding: Finding): string {
  if (finding.ruleCode === "02") {
    return `Shared bank account used by ${finding.employeeIds.length} employees`;
  }
  if (finding.ruleCode === "05") {
    return "Payroll variance vs prior period flagged for review";
  }
  return finding.evidence;
}

function csvEscape(value: string | number): string {
  return '"' + String(value).replaceAll('"', '""') + '"';
}

// ----------------------------------------------------------------------------
// Public API
// ----------------------------------------------------------------------------

export function buildPowerBiRows(input: ExportInput): PowerBiRow[] {
  const { rows, analysis, sourceFile, generatedAt = new Date() } = input;
  const auditId = buildAuditId(generatedAt);
  const auditDate = buildAuditDate(generatedAt);
  const auditYear = generatedAt.getFullYear();
  const payPeriodEnd = deriveFilePeriod(rows);

  return analysis.findings.map((finding) => {
    const primaryEmployeeId = finding.employeeIds[0] ?? "";
    return {
      audit_id: auditId,
      audit_date: auditDate,
      audit_year: auditYear,
      pay_period_end: payPeriodEnd,
      source_file: sourceFile,
      decision: analysis.decision,
      severity: finding.severity,
      employee_id: primaryEmployeeId,
      employee_name: resolveEmployeeName(primaryEmployeeId, rows),
      rule_code: finding.ruleCode,
      rule_name: finding.rule,
      evidence: sanitizeEvidence(finding),
      recommended_action: finding.action,
      resolution_status: "Open",
      approval_reference: "",
      resolved_date: "",
      notes: "",
      employee_ids_all: finding.employeeIds.join("; "),
    };
  });
}

export function powerBiRowsToCsv(rows: PowerBiRow[]): string {
  const headerLine = POWERBI_HEADERS.map(csvEscape).join(",");
  if (rows.length === 0) {
    return "\uFEFF" + headerLine + "\r\n";
  }
  const lines = rows.map((row) =>
    POWERBI_HEADERS.map((column) => csvEscape(row[column])).join(","),
  );
  return "\uFEFF" + headerLine + "\r\n" + lines.join("\r\n") + "\r\n";
}

export function exportPowerBiCsv(input: ExportInput): {
  csv: string;
  fileName: string;
  rowCount: number;
} {
  // generatedAt مُحدَّد مرة واحدة: يُمرَّر إلى buildPowerBiRows ويُستخدم
  // في اسم الملف — لضمان تطابق طابع الملف مع audit_id.
  const generatedAt = input.generatedAt ?? new Date();
  const resolvedInput: ExportInput = { ...input, generatedAt };
  const rows = buildPowerBiRows(resolvedInput);
  const csv = powerBiRowsToCsv(rows);
  const stamp = buildFileStamp(generatedAt);

  return {
    csv,
    fileName: `payroll-preflight-powerbi-${stamp}.csv`,
    rowCount: rows.length,
  };
}
