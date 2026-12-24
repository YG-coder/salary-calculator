// src/lib/constants.ts
// ────────────────────────────────────────────────────────────
// 보험료율 및 세율 상수 (2026년, 2027년 1~6월)
// 정책 연도는 policyYear.ts, 요율·상하한은 이 파일, 간이세액표는 data/에서 갱신합니다.
// ────────────────────────────────────────────────────────────

import { SITE } from './site'
import { TAX_YEAR_AS_OF, getKoreanYear } from './policyYear'
import { getMinimumHourlyWage } from './policy/annualRates'

export { getMinimumHourlyWage, getLongTermCareRate, getLongTermCareBasisLabel, MINIMUM_WAGE_PERIODS, LONG_TERM_CARE_RATE_PERIODS, LONG_TERM_CARE_BASIS_LABEL } from './policy/annualRates'

export { SITE }

export { TAX_YEAR, TAX_YEAR_AS_OF, TAX_YEAR_AS_OF_LABEL } from './policyYear'

// ── 4대보험 근로자 부담 요율 ────────────────────────────────
const HEALTH_INSURANCE_TOTAL_RATE = 0.0719
const LONG_TERM_CARE_INCOME_RATE = 0.009448

export const RATES = {
  /**
   * @deprecated 2026년 정적 콘텐츠 호환용입니다. 계산·표시에는
   * getPensionRate(date) 또는 getPensionRateForYear(year)를 사용하세요.
   */
  nationalPension: 0.0475,

  /**
   * 건강보험 근로자 부담율
   * 2026년 고시: 3.595% (사업주 동일, 합계 7.19%)
   */
  healthInsurance: HEALTH_INSURANCE_TOTAL_RATE / 2,
  /** 가입자·사용자 부담을 합친 법정 건강보험 요율 */
  healthInsuranceTotal: HEALTH_INSURANCE_TOTAL_RATE,

  /**
   * 화면 참고용 건강보험료 대비 비율 (약 13.14%).
   * 실제 계산은 보험료 월분별 비율을 쓴다(policy/annualRates.ts): 2026년 1~10월분은
   * 0.9448% / 7.19%의 정확한 분수, 11월분부터는 다섯째 자리에서 반올림한 13.14%.
   * 출처: 국민건강보험공단 2026년도 보험료율 안내, 2026-11-11 산정방식 변경 안내.
   */
  longTermCare: LONG_TERM_CARE_INCOME_RATE / HEALTH_INSURANCE_TOTAL_RATE,
  /** 노인장기요양보험법 시행령 제4조: 100만분의 9,448 */
  longTermCareIncome: LONG_TERM_CARE_INCOME_RATE,

  /**
   * 고용보험 근로자 부담율 (2026년 0.9%).
   * 계산은 기간별 자료(policy/employmentInsurance.ts)의 getEmploymentInsuranceRate(date)를 쓴다.
   */
  employment: 0.009,

  /** 지방소득세율 (소득세 대비) */
  localTax: 0.1,
} as const

/** 화면에 표시하는 공단의 장기요양 산식. 계산에 쓰는 월분별 비율은 policy/annualRates.ts에 있다. */
export const LONG_TERM_CARE_RATIO_LABEL = `${(RATES.longTermCareIncome * 100).toFixed(4)}% ÷ ${(RATES.healthInsuranceTotal * 100).toFixed(2)}%`

// ── 국민연금 사업장가입자 부담률 (연도별) ──────────────────────
// 국민연금법 부칙 <법률 제20903호, 2025.4.2> 제4조에 따라
// 2026~2032년에는 근로자와 사용자가 아래 비율을 각각 부담합니다.
// 2033년부터는 국민연금법 제88조 제3항 본칙(각 6.5%)이 적용됩니다.
export interface PensionRatePeriod {
  /** 이 부담률이 적용되는 첫 해 */
  effectiveYear: number
  /** 사업장가입자 근로자·사용자 각각의 부담률 */
  employeeRate: number
  /** 참고용 법정 적용 기간 */
  label: string
}

export const PENSION_RATE_PERIODS: readonly PensionRatePeriod[] = [
  { effectiveYear: 2025, employeeRate: 0.045, label: '~2025' },
  { effectiveYear: 2026, employeeRate: 0.0475, label: '2026' },
  { effectiveYear: 2027, employeeRate: 0.05, label: '2027' },
  { effectiveYear: 2028, employeeRate: 0.0525, label: '2028' },
  { effectiveYear: 2029, employeeRate: 0.055, label: '2029' },
  { effectiveYear: 2030, employeeRate: 0.0575, label: '2030' },
  { effectiveYear: 2031, employeeRate: 0.06, label: '2031' },
  { effectiveYear: 2032, employeeRate: 0.0625, label: '2032' },
  { effectiveYear: 2033, employeeRate: 0.065, label: '2033~' },
] as const

/** 계산 기준일에 적용되는 사업장가입자 근로자·사용자 각각의 국민연금 부담률을 반환합니다. */
export function getPensionRate(date: Date = TAX_YEAR_AS_OF): number {
  // Vercel 서버는 UTC이므로 Date#getFullYear()를 쓰면 한국시간 1월 1일 00:00~08:59에
  // 전년도 요율을 반환할 수 있습니다. 법정 시행일은 대한민국 표준시 기준입니다.
  const year = getKoreanYear(date)
  return getPensionRateForYear(year)
}

/** 특정 기준연도의 사업장가입자 근로자·사용자 각각의 국민연금 부담률을 반환합니다. */
export function getPensionRateForYear(year: number): number {
  let matched: PensionRatePeriod = PENSION_RATE_PERIODS[0]
  for (const period of PENSION_RATE_PERIODS) {
    if (year >= period.effectiveYear) matched = period
  }
  return matched.employeeRate
}

// ── 국민연금 기준소득월액 상·하한 (기간별) ────────────────────
// ⚠️ 조건: 국민연금 기준소득월액 상·하한은 매년 7월 1일 자로 변경 고시됩니다.
// "연도"만으로 값을 고정하면 안 되며, 반드시 적용 시작일(effectiveFrom)을
// 확인해서 계산 시점이 어느 구간에 속하는지 구분해야 합니다.
//
// 2026년은 상반기와 하반기의 기준소득월액 상·하한이 서로 다릅니다:
//   - 2026년 1~6월  : 2025.7.1~2026.6.30 고시값 적용 → 하한 400,000원 / 상한 6,370,000원
//   - 2026년 7~12월 : 2026.7.1~2027.6.30 고시값 적용 → 하한 410,000원 / 상한 6,590,000원
//
// 출처: 보건복지부 국민연금심의위원회(2026.1.9 의결), 국민연금공단
export interface PensionLimitPeriod {
  /** 이 값의 적용이 시작되는 날짜 (YYYY-MM-DD, 해당일 포함) */
  effectiveFrom: string
  /** 적용 종료일의 다음 날 (해당일 제외) */
  effectiveUntil: string
  /** 기준소득월액 하한 (원) */
  min: number
  /** 기준소득월액 상한 (원) */
  max: number
  /** 참고용 적용 기간 라벨 */
  label: string
}

/**
 * 국민연금 기준소득월액 상·하한 변경 이력 (적용 시작일 오름차순)
 * 새 고시값이 나오면 배열 끝에 새 구간을 추가하세요. 기존 값은 지우지 마세요
 * (과거 시점 계산 재현 및 상/하반기 비교 안내에 필요합니다).
 */
export const PENSION_LIMIT_PERIODS: readonly PensionLimitPeriod[] = [
  { effectiveFrom: '2025-07-01', effectiveUntil: '2026-07-01', min: 400_000, max: 6_370_000, label: '2025.7.1~2026.6.30' },
  { effectiveFrom: '2026-07-01', effectiveUntil: '2027-07-01', min: 410_000, max: 6_590_000, label: '2026.7.1~2027.6.30' },
] as const

const pensionLimitIntervals = PENSION_LIMIT_PERIODS.map(period => ({
  ...period,
  start: new Date(`${period.effectiveFrom}T00:00:00+09:00`).getTime(),
  end: new Date(`${period.effectiveUntil}T00:00:00+09:00`).getTime(),
}))

/**
 * 특정 시점(date)에 적용되는 국민연금 기준소득월액 상·하한을 반환합니다.
 * date를 생략하면 TAX_YEAR_AS_OF로 고정합니다. 미고시 기간은 계산하지 않습니다.
 *
 * ⚠️ 계산 로직에서는 반드시 이 함수를 사용하세요. "2026년이니까 X원" 처럼
 * 연도만으로 판단하면 2026년 1~6월 계산에 7월 이후 값이 잘못 적용됩니다.
 */
export function getPensionLimits(date: Date = TAX_YEAR_AS_OF): { min: number; max: number; label: string } {
  const time = date.getTime()
  const matched = pensionLimitIntervals.find(period => time >= period.start && time < period.end)
  if (!matched) throw new RangeError('해당 기준일의 국민연금 상·하한 데이터가 없습니다. 고시값을 갱신해 주세요.')
  return { min: matched.min, max: matched.max, label: matched.label }
}

/**
 * 화면 안내용 TAX_YEAR_AS_OF의 상·하한. 계산 시 명시한 기준일은 getPensionLimits로 조회합니다.
 */
export const PENSION_LIMITS = getPensionLimits(TAX_YEAR_AS_OF)

// ── 건강보험 직장가입자 보수월액보험료 상·하한 ────────────────────
// 출처: 보건복지부고시 제2025-222호 「월별 건강보험료액의 상한과 하한에 관한 고시」
//       (2025.12.24 개정, 2026.1.1 시행, 부칙 제2조: 2026년 1월분 보험료부터 적용)
//       제2조 제1호 직장가입자 보수월액보험료 상한 9,183,480원
//       제3조 제1호 직장가입자 보수월액보험료 하한 20,160원
// 두 금액은 근로자·사업주 부담을 합친 월별 보험료액이며, 일반 근로자는 그 50%를 부담합니다
// (국민건강보험법 제76조 제1항). 같은 고시 제2조 제2호의 4,591,740원은 직장가입자
// 소득월액보험료·지역가입자 월별 보험료액 상한이므로 보수월액보험료와 혼동하지 않습니다.
// ⚠️ 이 계산기는 일반 직장가입자(경감·면제 없음, 가입 대상)를 가정합니다. 보수가 0원이면
//    보수월액보험료 대상 보수가 없는 것으로 보아 0원으로 계산하고 하한을 부과하지 않습니다.
//    휴직 등 경감·면제, 단시간 근로자 등 가입 제외, 둘 이상 사업장 합산은 지원하지 않습니다.
export interface HealthPremiumLimitPeriod {
  /** 이 값의 적용이 시작되는 날짜 (YYYY-MM-DD, 해당일 포함) */
  effectiveFrom: string
  /** 적용 종료일의 다음 날 (해당일 제외) */
  effectiveUntil: string
  /** 보수월액보험료 월 상한 (근로자+사업주 합산, 원) */
  totalMax: number
  /** 보수월액보험료 월 하한 (근로자+사업주 합산, 원) */
  totalMin: number
  /** 참고용 적용 기간·출처 라벨 */
  label: string
}

/**
 * 보수월액보험료 상·하한 변경 이력 (적용 시작일 오름차순).
 * 새 고시값이 나오면 배열 끝에 새 구간을 추가하세요. 기존 값은 지우지 마세요.
 */
export const HEALTH_PREMIUM_LIMIT_PERIODS: readonly HealthPremiumLimitPeriod[] = [
  { effectiveFrom: '2026-01-01', effectiveUntil: '2027-01-01', totalMax: 9_183_480, totalMin: 20_160, label: '2026.1월분~ (보건복지부고시 제2025-222호)' },
] as const

const healthPremiumLimitIntervals = HEALTH_PREMIUM_LIMIT_PERIODS.map(period => ({
  ...period,
  start: new Date(`${period.effectiveFrom}T00:00:00+09:00`).getTime(),
  end: new Date(`${period.effectiveUntil}T00:00:00+09:00`).getTime(),
}))

export interface HealthPremiumLimits {
  /** 근로자 부담 월 상한 (합산 상한의 50%) */
  employeeMax: number
  /** 근로자 부담 월 하한 (합산 하한의 50%) */
  employeeMin: number
  /** 근로자+사업주 합산 월 상한 */
  totalMax: number
  /** 근로자+사업주 합산 월 하한 */
  totalMin: number
  label: string
}

/**
 * 특정 시점(date)에 적용되는 직장가입자 보수월액보험료 상·하한을 반환합니다.
 * date를 생략하면 TAX_YEAR_AS_OF로 고정합니다. 미고시 기간은 계산하지 않습니다.
 */
export function getHealthPremiumLimits(date: Date = TAX_YEAR_AS_OF): HealthPremiumLimits {
  const time = date.getTime()
  const matched = healthPremiumLimitIntervals.find(period => time >= period.start && time < period.end)
  if (!matched) throw new RangeError('해당 기준일의 건강보험료 상·하한 데이터가 없습니다. 고시값을 갱신해 주세요.')
  return {
    employeeMax: matched.totalMax / 2,
    employeeMin: matched.totalMin / 2,
    totalMax: matched.totalMax,
    totalMin: matched.totalMin,
    label: matched.label,
  }
}

/** 화면 안내용 TAX_YEAR_AS_OF의 보수월액보험료 상·하한. 계산 시 기준일은 getHealthPremiumLimits로 조회합니다. */
export const HEALTH_PREMIUM_LIMITS = getHealthPremiumLimits(TAX_YEAR_AS_OF)

export interface ApplicableHealthPremiumLimits extends HealthPremiumLimits {
  /** 해당 월분에 대해 고시된 금액이면 true. false면 새 고시 전이라 직전 고시 금액을 표시·비교용으로만 쓴다. */
  confirmed: boolean
}

/**
 * 2027년 상·하한은 국민건강보험법 시행령 제32조에 따라 새로 고시될 예정이며 2026-12-24 현재 고시 전이다.
 * 고시 전 기간에는 직전 고시를 confirmed: false로 돌려준다. 상·하한과 무관한 보수의 계산까지 멈추지 않게 하되,
 * 상·하한에 닿는 보수는 isHealthPremiumLimitSensitive()로 골라 화면에서 금액을 보류한다.
 * 새 고시를 HEALTH_PREMIUM_LIMIT_PERIODS에 추가하면 자동으로 confirmed가 된다.
 */
export function getApplicableHealthPremiumLimits(date: Date = TAX_YEAR_AS_OF): ApplicableHealthPremiumLimits {
  const time = date.getTime()
  if (healthPremiumLimitIntervals.some(period => time >= period.start && time < period.end)) {
    return { ...getHealthPremiumLimits(date), confirmed: true }
  }
  const latest = healthPremiumLimitIntervals[healthPremiumLimitIntervals.length - 1]
  if (!(time >= latest.end)) throw new RangeError('해당 기준일의 건강보험료 상·하한 데이터가 없습니다. 고시값을 갱신해 주세요.')
  return { ...getHealthPremiumLimits(new Date(latest.start)), confirmed: false }
}

/** 새 고시로 금액이 달라질 수 있는 보수인지. 하한은 해마다 올랐으므로 직전 하한의 10% 위까지 함께 보류한다(법정값이 아닌 여유 폭). */
export function isHealthPremiumLimitSensitive(uncappedEmployeeAmount: number, limits: ApplicableHealthPremiumLimits): boolean {
  if (limits.confirmed) return false
  return uncappedEmployeeAmount > limits.employeeMax || uncappedEmployeeAmount * 10 < limits.employeeMin * 11
}

// ── 소득세 누진세율 구간 [과세표준 상한, 세율, 누진공제액] ─────
// ℹ️ 참고: 매월 원천징수 소득세 계산(src/lib/incomeTax.ts)은 이 브라켓을 직접
// 적용하지 않고, 국세청 근로소득 간이세액표 조견표(src/lib/data/simplifiedTaxTable2026.ts)를
// 조회합니다. 이 상수는 콘텐츠 페이지의 세율 안내 표시용 및 종합소득세 설명용으로 유지합니다.
export const INCOME_TAX_BRACKETS: readonly [number, number, number][] = [
  [14_000_000, 0.06, 0],
  [50_000_000, 0.15, 1_260_000],
  [88_000_000, 0.24, 5_760_000],
  [150_000_000, 0.35, 15_440_000],
  [300_000_000, 0.38, 19_940_000],
  [500_000_000, 0.4, 25_940_000],
  [1_000_000_000, 0.42, 35_940_000],
  [Infinity, 0.45, 65_940_000],
] as const

// ── 근로소득공제 구간 (소득세법 제47조) ──────────────────────────
// 🐛 심각한 버그 발견 및 수정 (이번 간이세액표 구현 작업 중 발견):
//   이전 WAGE_DEDUCTION_BRACKETS는 INCOME_TAX_BRACKETS와 같은 "amount×rate - 누진공제액"
//   방식(세율이 커질수록 커지는 소득세 누진공제 방식)을 그대로 재사용했습니다. 그러나
//   근로소득공제는 반대로 소득이 커질수록 공제율이 "낮아지는"(70%→40%→15%→5%) 구조라
//   같은 계산식을 쓰면 부호가 반대로 적용되어, 총급여 1,500만원~1억원 구간에서
//   근로소득공제액이 실제보다 최대 수백만원~1천만원 이상 적게 계산되는 오류가 있었습니다
//   (예: 총급여 4,000만원 → 정상 8,850,000원인데 구버전은 1,500,000원으로 계산됨).
//   또한 상한 상수도 실제 법정 상한(2,000만원, 소득세법 제47조제1항 단서)이 아닌
//   1,400만원으로 잘못 설정되어 있었습니다. 아래 값은 소득세법 제47조 및 시행령
//   별표에 따라 재검증한 정상값입니다.
//
// 산식: base + (총급여액 - threshold) × rate, upTo 구간까지 순서대로 적용
// 마지막 구간(4,500만원 초과)의 5% 요율은 상한(2,000만원)에 도달할 때까지 계속 적용됩니다.
// ℹ️ 참고: 실제 월 원천징수 계산은 이 공식을 직접 쓰지 않고 간이세액표 조견표를
// 조회합니다(위 INCOME_TAX_BRACKETS 참고). 이 상수는 콘텐츠 페이지 안내용으로 유지합니다.
export const WAGE_DEDUCTION_STEPS: readonly {
  upTo: number
  threshold: number
  base: number
  rate: number
}[] = [
  { upTo: 5_000_000, threshold: 0, base: 0, rate: 0.7 },
  { upTo: 15_000_000, threshold: 5_000_000, base: 3_500_000, rate: 0.4 },
  { upTo: 45_000_000, threshold: 15_000_000, base: 7_500_000, rate: 0.15 },
  { upTo: Infinity, threshold: 45_000_000, base: 12_000_000, rate: 0.05 },
] as const

/** 근로소득공제 법정 최대 한도 (소득세법 제47조제1항 단서: 2천만원) */
export const WAGE_DEDUCTION_CAP = 20_000_000

// ── 근로소득세액공제 ─────────────────────────────────────────
/**
 * @deprecated 실제 월 원천징수 계산은 이 공식을 쓰지 않고 간이세액표 조견표를
 * 조회합니다(조견표 값 자체에 근로소득세액공제 구간별 한도가 이미 반영되어 있음,
 * src/lib/data/simplifiedTaxTable2026.ts). 이 상수는 콘텐츠 페이지 안내용으로만 유지합니다.
 * max(74만원 고정)는 총급여 3,300만원 이하에서만 유효하며, 실제로는 소득에 따라
 * 74만/66만/50만/20만원으로 단계적으로 축소됩니다(소득세법 제59조).
 */
export const TAX_CREDIT = {
  threshold: 1_300_000,
  lowerRate: 0.55,
  upperRate: 0.3,
  max: 740_000,
} as const

// ── 기본공제 1인당 금액 ───────────────────────────────────────
export const BASIC_DEDUCTION_PER_PERSON = 1_500_000

// ── 2026년 최저임금 ───────────────────────────────────────────
/** 2026년 시간당 최저임금 (원) */
export const MIN_HOURLY_WAGE_2026 = getMinimumHourlyWage(new Date('2026-01-01T00:00:00+09:00'))

// ── 사이트 정보 ───────────────────────────────────────────────
// 사이트 정보의 원본은 src/lib/site.ts에서 중앙 관리합니다.
export const SITE_URL = SITE.url
export const SITE_NAME = SITE.name
export const OPERATOR_EMAIL = SITE.operatorEmail
export const OPERATOR_NAME = SITE.operatorName
