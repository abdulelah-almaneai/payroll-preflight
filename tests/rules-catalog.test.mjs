// tests/rules-catalog.test.mjs
// ============================================================================
// P1.1b — Rules Catalog Tests
// ----------------------------------------------------------------------------
// يتحقق من سلامة كتالوج القواعد: 7 أكواد، أسماء عربية/إنجليزية،
// قوالب الأدلة، والربط بين اسم الـFinding (كما ينتجه analyzePayroll)
// وكوده الثابت.
//
// لا يعتمد على أي ملف آخر سوى lib/rules-catalog.ts.
// ============================================================================

import assert from "node:assert/strict";
import test from "node:test";

import {
  ALL_RULE_CODES,
  getRule,
  getRuleCodeByFindingName,
  isRuleCode,
  RULES_CATALOG,
} from "../lib/rules-catalog.ts";

// ----------------------------------------------------------------------------
// 1) الكتالوج يحتوي على 7 قواعد بالضبط، بأكواد 01..07
// ----------------------------------------------------------------------------
test("P1.1b: catalog exposes exactly 7 rules with codes 01-07", () => {
  const codes = Object.keys(RULES_CATALOG).sort();
  assert.deepEqual(codes, ["01", "02", "03", "04", "05", "06", "07"]);
});

// ----------------------------------------------------------------------------
// 2) ALL_RULE_CODES يعكس مفاتيح الكتالوج بدقة (لا زيادة ولا نقصان)
// ----------------------------------------------------------------------------
test("P1.1b: ALL_RULE_CODES mirrors catalog keys exactly", () => {
  const fromCatalog = Object.keys(RULES_CATALOG).sort();
  const fromList = [...ALL_RULE_CODES].sort();
  assert.deepEqual(fromList, fromCatalog);
});

// ----------------------------------------------------------------------------
// 3) كل قاعدة لها اسم إنجليزي وعربي غير فارغ
// ----------------------------------------------------------------------------
test("P1.1b: every rule has non-empty English and Arabic names", () => {
  for (const code of ALL_RULE_CODES) {
    const rule = RULES_CATALOG[code];
    assert.ok(rule.nameEn.trim().length > 0, `nameEn empty for rule ${code}`);
    assert.ok(rule.nameAr.trim().length > 0, `nameAr empty for rule ${code}`);
  }
});

// ----------------------------------------------------------------------------
// 4) كل قاعدة لها وصفان + إجراء عربي + قالب دليل عربي (كلها غير فارغة)
// ----------------------------------------------------------------------------
test("P1.1b: every rule has non-empty descriptions, action, and evidence template", () => {
  for (const code of ALL_RULE_CODES) {
    const rule = RULES_CATALOG[code];
    assert.ok(rule.descriptionEn.trim().length > 0, `descriptionEn empty for ${code}`);
    assert.ok(rule.descriptionAr.trim().length > 0, `descriptionAr empty for ${code}`);
    assert.ok(rule.actionAr.trim().length > 0, `actionAr empty for ${code}`);
    assert.ok(rule.evidenceTemplateAr.trim().length > 0, `evidenceTemplateAr empty for ${code}`);
  }
});

// ----------------------------------------------------------------------------
// 5) لا يوجد تكرار في الأسماء الإنجليزية (كل قاعدة فريدة)
// ----------------------------------------------------------------------------
test("P1.1b: no two rules share the same English name", () => {
  const seen = new Set();
  for (const code of ALL_RULE_CODES) {
    const name = RULES_CATALOG[code].nameEn;
    assert.ok(!seen.has(name), `duplicate nameEn: ${name}`);
    seen.add(name);
  }
});

// ----------------------------------------------------------------------------
// 6) getRule(code) يعيد نفس الكائن الموجود في الكتالوج
// ----------------------------------------------------------------------------
test("P1.1b: getRule returns the matching definition for each code", () => {
  for (const code of ALL_RULE_CODES) {
    assert.equal(getRule(code), RULES_CATALOG[code]);
  }
});

// ----------------------------------------------------------------------------
// 7) isRuleCode يميز بين الأكواد الصحيحة والخاطئة
// ----------------------------------------------------------------------------
test("P1.1b: isRuleCode accepts valid codes and rejects invalid ones", () => {
  for (const code of ALL_RULE_CODES) {
    assert.equal(isRuleCode(code), true);
  }
  assert.equal(isRuleCode("00"), false);
  assert.equal(isRuleCode("08"), false);
  assert.equal(isRuleCode("99"), false);
  assert.equal(isRuleCode(""), false);
  assert.equal(isRuleCode("abc"), false);
});

// ----------------------------------------------------------------------------
// 8) getRuleCodeByFindingName يربط الأسماء القانونية (التي ينتجها analyzePayroll)
// ----------------------------------------------------------------------------
test("P1.1b: getRuleCodeByFindingName resolves every canonical finding name", () => {
  assert.equal(getRuleCodeByFindingName("Duplicate employee ID"), "01");
  assert.equal(getRuleCodeByFindingName("Shared bank account"), "02");
  assert.equal(getRuleCodeByFindingName("Net pay mismatch"), "03");
  assert.equal(getRuleCodeByFindingName("Non-positive net pay"), "04");
  assert.equal(getRuleCodeByFindingName("Period variance"), "05");
  assert.equal(getRuleCodeByFindingName("Post-termination payment"), "06");
  assert.equal(getRuleCodeByFindingName("Missing bank account"), "07");
});

// ----------------------------------------------------------------------------
// 9) getRuleCodeByFindingName يربط أيضاً الأسماء البديلة (variantsEn)
//    مهم جداً للقاعدة 05 التي تنتج اسمين مختلفين في analyzePayroll
// ----------------------------------------------------------------------------
test("P1.1b: getRuleCodeByFindingName resolves variant names for rule 05", () => {
  assert.equal(getRuleCodeByFindingName("Unexplained payroll variance"), "05");
  assert.equal(getRuleCodeByFindingName("Documented payroll variance"), "05");
});

// ----------------------------------------------------------------------------
// 10) getRuleCodeByFindingName يعيد null للأسماء غير المعروفة
// ----------------------------------------------------------------------------
test("P1.1b: getRuleCodeByFindingName returns null for unknown names", () => {
  assert.equal(getRuleCodeByFindingName("Some future rule"), null);
  assert.equal(getRuleCodeByFindingName(""), null);
  assert.equal(getRuleCodeByFindingName("duplicate employee id"), null); // حساس لحالة الأحرف
});

// ----------------------------------------------------------------------------
// 11) قفل الاستقرار — كود لكل اسم إنجليزي (لا يتغير بعد اليوم)
//     هذا هو "Regression Lock" الخاص بالكتالوج.
// ----------------------------------------------------------------------------
test("P1.1b: code-to-name mapping is frozen (stability lock)", () => {
  const frozen = {
    "01": "Duplicate employee ID",
    "02": "Shared bank account",
    "03": "Net pay mismatch",
    "04": "Non-positive net pay",
    "05": "Period variance",
    "06": "Post-termination payment",
    "07": "Missing bank account",
  };
  for (const [code, nameEn] of Object.entries(frozen)) {
    assert.equal(RULES_CATALOG[code].nameEn, nameEn);
  }
});
