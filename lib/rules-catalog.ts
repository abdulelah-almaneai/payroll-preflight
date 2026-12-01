// lib/rules-catalog.ts
// ============================================================================
// Payroll Preflight — Rules Catalog (Rule Codes + Arabic Messages)
// ----------------------------------------------------------------------------
// مرجع مركزي واحد لكل قواعد التدقيق: كود ثابت + اسم عربي وإنجليزي
// + وصف + قالب دليل عربي + إجراء موصى به بالعربية.
//
// لماذا هذا الملف؟
//   - يمنح كل قاعدة "كوداً ثابتاً" يُستخدم في Power BI والتقارير.
//   - يفصل "الرسائل العربية" عن "منطق القواعد" — يمكن تحديث النصوص
//     دون لمس محرك التحليل.
//   - تمهيد لـV2.0: كل كود سيُربط بمادة من نظام العمل السعودي لاحقاً.
//
// ملاحظة: هذا الملف لا يعتمد على أي ملف آخر، ولا يغيّر أي سلوك حالي.
// ============================================================================

export type RuleCode = "01" | "02" | "03" | "04" | "05" | "06" | "07";

export type RuleDefinition = {
  /** كود ثابت — لا يتغير أبداً بعد النشر */
  code: RuleCode;
  /** الاسم القانوني كما يظهر في Finding.rule */
  nameEn: string;
  /** الاسم العربي */
  nameAr: string;
  /** أسماء إنجليزية بديلة قد ينتجها analyzePayroll لنفس القاعدة */
  variantsEn: string[];
  /** أسماء عربية بديلة */
  variantsAr: string[];
  /** وصف القاعدة — لعرضه في شاشة Audit Rules */
  descriptionEn: string;
  descriptionAr: string;
  /** قالب الدليل بالعربية — placeholders: {count},{amount},{account},{percent},{reason} */
  evidenceTemplateAr: string;
  /** الإجراء الموصى به بالعربية */
  actionAr: string;
};

export const RULES_CATALOG: Record<RuleCode, RuleDefinition> = {
  "01": {
    code: "01",
    nameEn: "Duplicate employee ID",
    nameAr: "تكرار رقم الموظف",
    variantsEn: [],
    variantsAr: [],
    descriptionEn: "Flags repeated employee IDs before totals are approved.",
    descriptionAr: "يكشف تكرار رقم الموظف في أكثر من صف قبل اعتماد إجمالي الرواتب.",
    evidenceTemplateAr: "يوجد {count} صفوف بنفس رقم الموظف",
    actionAr: "حدد الصف الصحيح واحذف الصف المكرر قبل الاعتماد",
  },
  "02": {
    code: "02",
    nameEn: "Shared bank account",
    nameAr: "حساب بنكي مشترك",
    variantsEn: [],
    variantsAr: [],
    descriptionEn: "Finds one account assigned to different employees.",
    descriptionAr: "يكشف حساباً بنكياً واحداً مخصصاً لأكثر من موظف.",
    evidenceTemplateAr: "الحساب {account} مخصص لـ {count} موظفين",
    actionAr: "تحقق من ملكية الحساب واحصل على اعتماد كتابي قبل الصرف",
  },
  "03": {
    code: "03",
    nameEn: "Net pay mismatch",
    nameAr: "عدم تطابق صافي الراتب",
    variantsEn: [],
    variantsAr: [],
    descriptionEn: "Reconciles gross pay, deductions, and net pay.",
    descriptionAr: "يطابق إجمالي الراتب مع الخصومات وصافي الراتب المعلن.",
    evidenceTemplateAr: "الفرق بين الصافي المعلن والصافي المحتسب هو {amount}",
    actionAr: "أعد حساب صافي الراتب وتأكد من صحة الخصومات",
  },
  "04": {
    code: "04",
    nameEn: "Non-positive net pay",
    nameAr: "صافي راتب صفر أو سالب",
    variantsEn: [],
    variantsAr: [],
    descriptionEn: "Stops zero or negative employee payments for review.",
    descriptionAr: "يوقف الرواتب التي يكون صافيها صفراً أو سالباً للمراجعة.",
    evidenceTemplateAr: "صافي الراتب المحتسب هو {amount}",
    actionAr: "أوقف الصرف وراجع الخصومات أو مبالغ الاسترداد",
  },
  "05": {
    code: "05",
    nameEn: "Period variance",
    nameAr: "تغير كبير عن الفترة السابقة",
    variantsEn: ["Unexplained payroll variance", "Documented payroll variance"],
    variantsAr: ["تغير غير مبرر عن الفترة السابقة", "تغير موثق عن الفترة السابقة"],
    descriptionEn: "Surfaces movements of 35% or more and preserves documented reasons.",
    descriptionAr: "يكشف تغيرات صافي الراتب بنسبة 35% أو أكثر ويحفظ الأسباب الموثقة.",
    evidenceTemplateAr: "تغير صافي الراتب بنسبة {percent}% عن الفترة السابقة{reason}",
    actionAr: "حدد السبب وتحقق من المستندات والاعتماد قبل الصرف",
  },
  "06": {
    code: "06",
    nameEn: "Post-termination payment",
    nameAr: "راتب بعد انتهاء الخدمة",
    variantsEn: [],
    variantsAr: [],
    descriptionEn: "Checks payments against termination dates and status.",
    descriptionAr: "يطابق صرف الرواتب مع تاريخ انتهاء الخدمة وحالة الموظف.",
    evidenceTemplateAr: "صرف بمبلغ {amount} لموظف منتهية خدمته أو غير نشط",
    actionAr: "تحقق من المخالصة النهائية أو احذف الموظف من المسير",
  },
  "07": {
    code: "07",
    nameEn: "Missing bank account",
    nameAr: "حساب بنكي مفقود",
    variantsEn: [],
    variantsAr: [],
    descriptionEn: "Catches missing destination bank-account details.",
    descriptionAr: "يكشف الموظفين الذين تنقصهم بيانات الحساب البنكي.",
    evidenceTemplateAr: "لا يوجد حساب بنكي مسجل للتحويل",
    actionAr: "أكمل بيانات الحساب البنكي قبل الصرف",
  },
};

export const ALL_RULE_CODES: readonly RuleCode[] = [
  "01", "02", "03", "04", "05", "06", "07",
] as const;

export function getRule(code: RuleCode): RuleDefinition {
  return RULES_CATALOG[code];
}

export function isRuleCode(value: string): value is RuleCode {
  return Object.prototype.hasOwnProperty.call(RULES_CATALOG, value);
}

/**
 * يربط اسم القاعدة (كما يظهر في Finding.rule) بكودها الثابت.
 * يُستخدم في P1.2 لإضافة ruleCode لكل finding.
 */
export function getRuleCodeByFindingName(findingName: string): RuleCode | null {
  for (const code of ALL_RULE_CODES) {
    const rule = RULES_CATALOG[code];
    if (rule.nameEn === findingName) return code;
    if (rule.variantsEn.includes(findingName)) return code;
  }
  return null;
}
