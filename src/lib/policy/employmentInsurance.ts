/**
 * 고용보험 실업급여 보험료율의 근로자 부담분(1/2). 사업주도 같은 비율을 부담한다.
 * 근거: 고용산재보험료징수법 제13조·제14조, 같은 법 시행령 제12조 제1항 제2호(1천분의 18).
 *
 * ⚠️ 2027년 갱신 방법: 1천분의 20으로 올리는 시행령이 공포되면 배열 끝에
 *    { effectiveFrom: '2027-01-01', employeeRate: 0.01, source: '대통령령 제○○호' } 한 줄을 추가한다.
 *    그러면 계산·화면 요율이 바뀌고 '확정 전' 안내는 자동으로 사라진다. (docs/2027-policy-registration.md)
 */
export interface EmploymentInsurancePeriod {
  /** 적용 시작일 (보험료 월분 기준, 해당일 포함) */
  effectiveFrom: string
  employeeRate: number
  source: string
}

export const EMPLOYMENT_INSURANCE_PERIODS: readonly EmploymentInsurancePeriod[] = [
  // 만료일이 없는 현행 규정이다. 개정 시행령이 공포되기 전까지 2027년에도 법적으로 유효하다.
  { effectiveFrom: '2022-07-01', employeeRate: 0.009, source: '고용산재보험료징수법 시행령 제12조 [대통령령 제35935호]' },
]

/** 입법예고된 인상안. 확정 요율이 아니며 계산 결과의 비교 안내에만 쓴다. */
export const PROPOSED_EMPLOYMENT_INSURANCE = {
  effectiveFrom: '2027-01-01',
  employeeRate: 0.01,
  source: '고용노동부공고 제2026-450호 (2026-09-22 입법예고, 1천분의 18 → 1천분의 20)',
  checkedOn: '2026-12-24',
} as const

const startOf = (date: string) => Date.parse(`${date}T00:00:00+09:00`)

function periodAt(date: Date): EmploymentInsurancePeriod {
  const time = date.getTime()
  let matched: EmploymentInsurancePeriod | undefined
  for (const period of EMPLOYMENT_INSURANCE_PERIODS) if (time >= startOf(period.effectiveFrom)) matched = period
  if (!matched) throw new RangeError('해당 기준일의 고용보험료율 데이터가 없습니다.')
  return matched
}

export function getEmploymentInsuranceRate(date: Date): number {
  return periodAt(date).employeeRate
}

/** 기준일에 적용될 수 있지만 아직 확정되지 않은 인상안. 없거나 이미 확정됐으면 null. */
export function getProposedEmploymentInsurance(date: Date): typeof PROPOSED_EMPLOYMENT_INSURANCE | null {
  const from = startOf(PROPOSED_EMPLOYMENT_INSURANCE.effectiveFrom)
  if (!(date.getTime() >= from)) return null
  return startOf(periodAt(date).effectiveFrom) >= from ? null : PROPOSED_EMPLOYMENT_INSURANCE
}
