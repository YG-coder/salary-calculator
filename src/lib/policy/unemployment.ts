/** 일반 근로자 구직급여. 확정·검증한 이직일 구간만 계산한다. */
interface UnemploymentPeriod {
  start: string
  endExclusive: string
  hourlyMinimum: number
  /** 확정된 1일 상한액. 상한이 확정되지 않은 해는 null */
  dailyMaximum: number | null
  /**
   * 현행 시행령의 1일 상한액. dailyMaximum이 null인 해에는 "상한이 어떻게 정해져도 같은 금액인지"를 가르는 데만 쓴다.
   */
  maximumInForce: number
}

/**
 * ⚠️ 2027년 갱신 방법: 고용보험법 시행령 제68조 개정이 공포되면 2027년 dailyMaximum에 확정 상한을 넣는다.
 *    입법예고안은 기초일액 상한 = 최저임금 8시간분 × 1천분의 1,374로, 60%는 70,568.64원이다(확정 아님).
 *    원 미만 처리도 공포문·고용노동부 안내로 확인한 뒤 넣는다. (docs/unemployment-policy.md)
 */
export const UNEMPLOYMENT_PERIODS: readonly UnemploymentPeriod[] = [
  { start: '2026-01-01', endExclusive: '2027-01-01', hourlyMinimum: 10320, dailyMaximum: 68100, maximumInForce: 68100 },
  { start: '2027-01-01', endExclusive: '2028-01-01', hourlyMinimum: 10700, dailyMaximum: null, maximumInForce: 68100 },
]

// 근거와 미확인 범위: docs/unemployment-policy.md
export function getUnemploymentPolicy(separationDate: string): UnemploymentPeriod {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(separationDate)) {
    throw new RangeError('이직확인서의 이직일을 입력해 주세요.')
  }
  const date = new Date(`${separationDate}T00:00:00Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== separationDate) {
    throw new RangeError('올바른 이직일을 입력해 주세요.')
  }
  const period = UNEMPLOYMENT_PERIODS.find(p => separationDate >= p.start && separationDate < p.endExclusive)
  if (!period) throw new RangeError('해당 이직일의 실업급여 기준은 아직 지원하지 않습니다.')
  return period
}

export function unconfirmedMaximumReason(separationDate: string, minDailyBenefit: number): string {
  return `${separationDate.slice(0, 4)}년 상한 확정 여부 미확인으로 계산을 보류합니다. 입력한 임금은 1일 상한액에 따라 금액이 달라지는데, ` +
    `새 상한을 정하는 고용보험법 시행령이 아직 공포되지 않았습니다. 1일 하한액은 ${minDailyBenefit.toLocaleString('ko-KR')}원입니다.`
}

export function getUnemploymentLimits(separationDate: string, dailyHours: number) {
  const policy = getUnemploymentPolicy(separationDate)
  if (!Number.isFinite(dailyHours) || dailyHours <= 0 || dailyHours > 24) {
    throw new RangeError('이직 전 1일 평균 소정근로시간을 0 초과 24 이하로 입력해 주세요.')
  }
  // 예규 제221호 제3조: 소수 시간 올림, 최대 8시간. 과거 4시간 하한은 적용하지 않는다.
  const appliedHours = Math.min(Math.ceil(dailyHours), 8)
  const minDailyBenefit = policy.hourlyMinimum * appliedHours * 4 / 5
  if (policy.dailyMaximum !== null && minDailyBenefit > policy.dailyMaximum) {
    throw new RangeError('실업급여 상·하한 기준을 다시 확인해야 하므로 계산을 보류합니다.')
  }
  return {
    minDailyBenefit, maxDailyBenefit: policy.dailyMaximum, maximumInForce: policy.maximumInForce,
    appliedHours, hourlyMinimum: policy.hourlyMinimum,
  }
}

/** 기준연도만 올리고 실업급여 기준(최저임금·상한 확정 여부)을 빠뜨리는 배포를 차단한다. */
export function assertUnemploymentPolicyYear(year: number): void {
  for (const date of [`${year}-01-01`, `${year}-12-31`]) getUnemploymentLimits(date, 8)
}
