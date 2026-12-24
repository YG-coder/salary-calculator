// src/lib/salary.ts
// ────────────────────────────────────────────────────────────
// 수정 이력:
//   v1.0  최초 구현
//   v1.1  비과세 ÷12 버그 수정 (월 단위 그대로 사용)
//         고용보험(0.9%) 추가
//         constants.ts 분리
//   v1.2  WAGE_DEDUCTION_BRACKETS Infinity 구간 버그 수정
//         calcWageDeduction() 함수 분리로 1억 초과 공제 정상화
//   v1.3  국민연금 상·하한 2026 상/하반기 분기 (getPensionLimits)
//         소득세 계산을 종합소득세 월할 근사 → 실제 근로소득 간이세액표
//         (소득세법 시행령 별표2) 산식으로 교체 (src/lib/incomeTax.ts)
//   v1.4  건강보험 직장가입자 보수월액보험료 상·하한 적용 (getHealthPremiumLimits,
//         보건복지부고시 제2025-222호). 장기요양은 상·하한 적용 후 건강보험료에 연동.
// ────────────────────────────────────────────────────────────

import { TAX_YEAR_AS_OF, assertCalculationDate } from './policyYear'
import { calculateNationalPension } from './pension'
import { calculateEmployeeEmploymentInsurance, calculateEmployeeHealthInsurance, calculateLongTermCare, calculateLocalTax } from './insurancePremiums'
import { calcSimplifiedWithholdingTax, isHighIncomeMonthly, type WithholdingPercentage } from './incomeTax'

// ── 타입 정의 ────────────────────────────────────────────────

export interface SalaryInput {
  withholdingPercentage?: WithholdingPercentage // 생략 시 100%
  annualSalary: number  // 연봉 (원, 세전)
  nonTaxable:   number  // 월 비과세 금액 (원) — 월 단위 입력
  dependents:   number  // 부양가족 수 (본인 포함, 최소 1)
  /**
   * 공제대상가족 중 8세 이상 20세 이하 자녀 수 (선택, 기본값 0)
   * (근거: 소득세법 시행령 별표2 제3호 — 자녀 1명당 월 세액에서 정액 차감)
   */
  childCount8to20?: number
}

export interface SalaryBreakdown {
  nationalPension: number  // 국민연금 (월)
  healthInsurance: number  // 건강보험 (월)
  longTermCare:    number  // 장기요양보험 (월)
  employment:      number  // 고용보험 (월)
  incomeTax:       number  // 소득세 (월)
  localTax:        number  // 지방소득세 (월)
  totalDeduction:  number  // 총 공제 (월)
}

/**
 * 계산 과정에서 "특정 임계점을 넘었는지"를 알려주는 플래그.
 * 콘텐츠(연봉별 실수령액 페이지)가 이 플래그를 근거로, 그 연봉에서만 실제로
 * 발생한 계산상의 사건(상한 도달, 고소득 산식 진입 등)을 노출하는 데 사용합니다.
 * 값은 모두 이 계산에서 실제로 일어난 사실이며 추정이 아닙니다.
 */
export interface SalaryFlags {
  /** 천원 미만 절사한 월 과세소득이 국민연금 기준소득월액 상한을 초과함 */
  pensionCapped: boolean
  /** 천원 미만 절사한 월 과세소득이 국민연금 기준소득월액 하한에 못 미쳐 하한을 기준으로 계산함(하한과 같으면 false) */
  pensionFloored: boolean
  /** 월 과세소득이 간이세액표 조견표 상한(1천만원)을 초과하여 고소득 전용 산식으로 소득세를 계산함 */
  usedHighIncomeTaxFormula: boolean
  /** 요율대로 계산한 건강보험료가 보수월액보험료 월 상한(근로자 부담분)을 넘어 상한으로 고정됨 */
  healthInsuranceCapped: boolean
  /** 요율대로 계산한 건강보험료가 보수월액보험료 월 하한(근로자 부담분)에 못 미쳐 하한으로 올림 */
  healthInsuranceFloored: boolean
  /** 건강보험 상·하한 새 고시 전이라 금액이 달라질 수 있음(2027년). 화면은 금액을 보류한다. */
  healthLimitUnconfirmed: boolean
}

export interface SalaryResult {
  monthlyGross:    number          // 월 세전
  monthlyNet:      number          // 월 실수령
  annualNet:       number          // 연 실수령
  annualDeduction: number          // 연 총 공제
  breakdown:       SalaryBreakdown // 월 공제 내역
  flags:           SalaryFlags     // 계산 임계점 도달 여부
}

// ── 메인 계산 함수 ────────────────────────────────────────────
// asOfDate: 계산 기준 시점 (기본값: TAX_YEAR_AS_OF)
// ⚠️ 조건: 국민연금 기준소득월액 상·하한은 매년 7월 1일 자로 변경되므로, 이 값에
// 따라 2026년 1~6월과 7월 이후에 서로 다른 상·하한이 적용됩니다.
// (getPensionLimits() 참고 — src/lib/constants.ts)
// ⚠️ 조건: 소득세 자녀세액공제 금액도 2026.3.1 시행일을 기준으로 신/구가 나뉘므로
// asOfDate를 calcSimplifiedWithholdingTax()에도 그대로 전달합니다.
export function calculateSalary(input: SalaryInput, asOfDate: Date = TAX_YEAR_AS_OF): SalaryResult {
  assertCalculationDate(asOfDate)
  const { annualSalary, nonTaxable, dependents, childCount8to20 = 0, withholdingPercentage } = input

  // 월 세전 급여
  const monthlyGross = Math.floor(annualSalary / 12)

  // 월 과세 급여: nonTaxable 은 이미 월 단위 → 그대로 차감
  const monthlyTaxable = Math.max(0, monthlyGross - nonTaxable)

  // ── 국민연금 ─────────────────────────────────────────────
  // 상·하한은 계산 기준 시점(asOfDate)에 맞는 구간 값을 조회해서 사용합니다.
  const pension = calculateNationalPension(monthlyTaxable, asOfDate)
  const nationalPension = pension.amount

  // ── 건강보험 ─────────────────────────────────────────────
  // 보수월액보험료 상·하한(보건복지부 고시)을 적용한 근로자 부담분. 보수 0원은 0원.
  const health = calculateEmployeeHealthInsurance(monthlyTaxable, asOfDate)
  const healthInsurance = health.amount

  // ── 장기요양 ─────────────────────────────────────────────
  // 상·하한이 적용된 건강보험료에 연동한다 (상한 도달 시 장기요양도 상한 기준 금액).
  const longTermCare = calculateLongTermCare(healthInsurance, asOfDate)

  // ── 고용보험 ─────────────────────────────────────────────
  const employment = calculateEmployeeEmploymentInsurance(monthlyTaxable, asOfDate)

  // ── 소득세 (근로소득 간이세액표 기준, src/lib/incomeTax.ts) ───
  // asOfDate를 그대로 전달해 자녀세액공제 신/구 금액을 2026.3.1 기준으로 분기합니다.
  const incomeTax = calcSimplifiedWithholdingTax(
    {
      monthlyTaxable,
      dependents: Math.max(1, dependents),
      childCount8to20,
      withholdingPercentage,
    },
    asOfDate,
  )

  // ── 지방소득세 ────────────────────────────────────────────
  const localTax = calculateLocalTax(incomeTax)

  // ── 합산 ─────────────────────────────────────────────────
  const totalDeduction =
    nationalPension + healthInsurance + longTermCare +
    employment + incomeTax + localTax

  return {
    monthlyGross,
    monthlyNet:      monthlyGross - totalDeduction,
    annualNet:       (monthlyGross - totalDeduction) * 12,
    annualDeduction: totalDeduction * 12,
    breakdown: {
      nationalPension,
      healthInsurance,
      longTermCare,
      employment,
      incomeTax,
      localTax,
      totalDeduction,
    },
    flags: {
      // 상한 초과 시에만 true. 천원 미만 절사한 소득월액이 상한을 초과한 경우입니다.
      pensionCapped: pension.capped,
      // 하한 미달 시에만 true. 하한과 같은 금액은 요율 그대로이므로 false.
      pensionFloored: pension.floored,
      usedHighIncomeTaxFormula: isHighIncomeMonthly(monthlyTaxable),
      healthInsuranceCapped: health.capped,
      healthInsuranceFloored: health.floored,
      healthLimitUnconfirmed: health.limitUnconfirmed,
    },
  }
}

// ── 포맷 유틸 ─────────────────────────────────────────────────

export function formatKRW(value: number): string {
  return value.toLocaleString('ko-KR') + '원'
}

export function formatKRWShort(value: number): string {
  if (value >= 100_000_000) {
    return `${(value / 100_000_000).toFixed(1)}억원`
  }
  if (value >= 10_000) {
    return `${Math.floor(value / 10_000).toLocaleString('ko-KR')}만원`
  }
  return formatKRW(value)
}
