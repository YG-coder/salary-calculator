import {
  getApplicableHealthPremiumLimits, getLongTermCareBasisLabel, getLongTermCareRate,
  getMinimumHourlyWage, getPensionLimits, getPensionRate, RATES,
} from './constants'
import { calculateNationalPension } from './pension'
import { calculateEmployeeEmploymentInsurance } from './insurancePremiums'
import { getEmploymentInsuranceRate, getProposedEmploymentInsurance } from './policy/employmentInsurance'
import { getUnemploymentLimits } from './policy/unemployment'
import type { LongTermCareRatePeriod } from './policy/annualRates'
import type { PayrollBasis } from './policyYear'
import { createFloor10Rate } from './rateMath'

function getLongTermCareRateLabel(period: LongTermCareRatePeriod): string {
  return `${(period.healthPremiumNumerator / period.healthPremiumDenominator * 100).toFixed(2)}%`
}

/** 공포문을 확인하지 못한 장기요양 비율이면 안내에 쓸 라벨. 확인됐으면 null. */
export function getUnpromulgatedLongTermCareRateLabel(asOf: Date): string | null {
  const period = getLongTermCareRate(asOf)
  return period.awaitingPromulgation ? getLongTermCareRateLabel(period) : null
}

/** 안내 글·표·결과에 보여 주는 요율. 화면 문자열에 숫자를 직접 쓰지 않고 선택한 기준에서 만든다. */
export function getPolicyFigures(basis: PayrollBasis) {
  const { asOf, year } = basis
  const pensionRate = getPensionRate(asOf)
  const pensionLimits = getPensionLimits(asOf)
  const longTermCare = getLongTermCareRate(asOf)
  const employmentRate = getEmploymentInsuranceRate(asOf)
  return {
    year,
    label: basis.label,
    longTermCareBasisLabel: getLongTermCareBasisLabel(asOf),
    pensionRateLabel: `${(pensionRate * 100).toFixed(2)}%`,
    pensionTotalRateLabel: `${(pensionRate * 200).toFixed(1)}%`,
    pensionMinMan: Math.floor(pensionLimits.min / 10_000),
    pensionMaxMan: Math.floor(pensionLimits.max / 10_000),
    /** 상한에서의 근로자 부담액 */
    pensionMaxEmployee: calculateNationalPension(pensionLimits.max, asOf).amount,
    healthRateLabel: `${(RATES.healthInsurance * 100).toFixed(3)}%`,
    healthLimits: getApplicableHealthPremiumLimits(asOf),
    longTermCareRateLabel: getLongTermCareRateLabel(longTermCare),
    longTermCareRatioLabel: `${(longTermCare.incomeRatePerMillion / 10_000).toFixed(4)}% ÷ ${(longTermCare.healthRatePer10000 / 100).toFixed(2)}%`,
    employmentRateLabel: `${(employmentRate * 100).toFixed(1)}%`,
    /** 인상안이 예고됐지만 확정 전이면 true */
    employmentPending: getProposedEmploymentInsurance(asOf) !== null,
    /** 근로자 4대보험 합계의 대략적인 비율 */
    employeeInsuranceShareLabel: year === 2026 ? '약 9%' : '약 10%',
    minimumHourlyWage: getMinimumHourlyWage(asOf),
  }
}
export type PolicyFigures = ReturnType<typeof getPolicyFigures>

/** 확정 전인 고용보험 인상안이 시행되면 월 부담이 얼마나 늘어나는지. 해당 없으면 null. */
export function getEmploymentIncreaseIfRaised(monthlyTaxable: number, asOf: Date) {
  const proposed = getProposedEmploymentInsurance(asOf)
  if (!proposed) return null
  const taxable = Math.max(0, monthlyTaxable)
  return {
    currentRateLabel: `${(getEmploymentInsuranceRate(asOf) * 100).toFixed(1)}%`,
    proposedRateLabel: `${(proposed.employeeRate * 100).toFixed(1)}%`,
    increase: createFloor10Rate(proposed.employeeRate)(taxable) - calculateEmployeeEmploymentInsurance(taxable, asOf),
  }
}

/** 빌드 로그에 남기는 확정 전 항목. 빌드를 막지는 않지만 잊지 않게 한다. */
export function listPendingPolicies(basis: PayrollBasis): string[] {
  const items: string[] = []
  if (getProposedEmploymentInsurance(basis.asOf)) items.push('고용보험 실업급여 보험료율(1.8% → 2.0% 인상안)')
  if (!getApplicableHealthPremiumLimits(basis.asOf).confirmed) items.push('건강보험 보수월액보험료 상·하한 고시')
  if (getUnemploymentLimits(`${basis.year}-01-01`, 8).maxDailyBenefit === null) items.push('구직급여 1일 상한액')
  return items
}
