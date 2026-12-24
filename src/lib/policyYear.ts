/**
 * 계산기·정적 페이지·빌드 검사가 공유하는 정책 기준.
 *
 * TAX_YEAR(2026)와 TAX_YEAR_AS_OF는 "기준일을 넘기지 않은 계산"이 언제 실행돼도 같은 2026년 값을 돌려주게 하는
 * 고정 기본값이다. 화면은 이 기본값에 기대지 않고, 한국시간으로 고른 기준(아래 PolicyPhase)을 항상 넘긴다.
 */
export const TAX_YEAR = 2026
export const TAX_YEAR_AS_OF = new Date(`${TAX_YEAR}-12-31T12:00:00+09:00`)
export const TAX_YEAR_AS_OF_LABEL = `${TAX_YEAR}년 7~12월 기준`

/**
 * 급여 계산(4대보험+원천징수)을 지원하는 기간의 끝(제외).
 * 국민연금 기준소득월액 상·하한 고시(보건복지부고시 제2026-31호)가 2027-06-30까지만 정한다.
 * 다음 고시를 constants.ts에 등록한 뒤에만 뒤로 옮긴다.
 */
export const PAYROLL_SUPPORT_UNTIL = '2027-07-01'
/**
 * 간이세액표·상여 원천징수만 쓰는 계산의 지원 끝(제외). 별표2는 만료일이 없는 현행 시행령이지만,
 * 확인하지 않은 해로 넘기지 않도록 2027년까지만 연다.
 */
export const WITHHOLDING_SUPPORT_UNTIL = '2028-01-01'

const koreanYearFormatter = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', year: 'numeric' })
const seoulMidnight = (date: string) => Date.parse(`${date}T00:00:00+09:00`)
const supportStart = seoulMidnight(`${TAX_YEAR}-01-01`)
const payrollEnd = seoulMidnight(PAYROLL_SUPPORT_UNTIL)
const withholdingEnd = seoulMidnight(WITHHOLDING_SUPPORT_UNTIL)
const year2027 = seoulMidnight('2027-01-01')

/** 한국시간 연도 경계를 서버 시간대와 무관하게 판단하며 포맷터를 재사용한다. */
export function getKoreanYear(date: Date): number {
  return Number(koreanYearFormatter.format(date))
}

/** 보험·세액표 전체가 준비된 기간에 한해 급여를 계산한다. */
export function assertCalculationDate(date: Date): void {
  const time = date.getTime()
  if (!(time >= supportStart && time < payrollEnd)) {
    throw new RangeError('2026년 1월~2027년 6월 정책 데이터로만 계산할 수 있습니다. 기준일과 정책 데이터를 확인해 주세요.')
  }
}

/** 국민연금 상·하한과 무관한 원천징수 세액은 급여 계산보다 넓은 기간을 지원한다. */
export function assertWithholdingDate(date: Date): void {
  const time = date.getTime()
  if (!(time >= supportStart && time < withholdingEnd)) {
    throw new RangeError('2026~2027년 원천징수 기준으로만 계산할 수 있습니다. 기준일과 정책 데이터를 확인해 주세요.')
  }
}

/** 오래된 정책으로 새 배포하는 것을 막는다. 지원 기간이 끝난 뒤의 빌드는 실패한다. */
export function assertPolicyFresh(now: Date = new Date()): void {
  if (now.getTime() >= payrollEnd) {
    throw new Error(`계산 정책 갱신 필요: 급여 계산 기준은 한국시간 ${PAYROLL_SUPPORT_UNTIL} 전까지만 등록돼 있습니다. 세액표·보험 요율·상하한을 검토하고 다음 기간을 등록하세요.`)
  }
}

// ── 화면이 고르는 기준 ─────────────────────────────────────────
/** 한국시간으로 나눈 시기. 화면의 자동 기준은 모두 여기서 정한다. */
export type PolicyPhase = '2026' | '2027H1' | '2027H2' | 'after2027'

const PHASE_STARTS: readonly { phase: PolicyPhase; start: number }[] = [
  { phase: '2027H1', start: year2027 },
  { phase: '2027H2', start: payrollEnd },
  { phase: 'after2027', start: withholdingEnd },
]

export function getPolicyPhase(now: number = Date.now()): PolicyPhase {
  let phase: PolicyPhase = '2026'
  for (const item of PHASE_STARTS) if (now >= item.start) phase = item.phase
  return phase
}

/** 다음 전환 시각까지 남은 밀리초. 더 전환할 시기가 없으면 null. */
export function msUntilNextPhase(now: number = Date.now()): number | null {
  const next = PHASE_STARTS.find(item => item.start > now)
  return next ? next.start - now : null
}

export type PayrollBasisId = '2026' | '2027H1'
/** 급여 계산 한 번에 쓰는 기준. 날짜는 보험료 월분을 고르며, 소득세는 같은 기간의 지급일 기준이다. */
export interface PayrollBasis {
  id: PayrollBasisId
  year: PolicyYear
  asOf: Date
  /** 예: 2026년 7~12월 기준 */
  label: string
  /** 선택 버튼 문구 */
  optionLabel: string
}

export type PolicyYear = 2026 | 2027

export const PAYROLL_BASES: readonly PayrollBasis[] = [
  { id: '2026', year: 2026, asOf: TAX_YEAR_AS_OF, label: TAX_YEAR_AS_OF_LABEL, optionLabel: '2026년 7~12월' },
  { id: '2027H1', year: 2027, asOf: new Date('2027-06-30T12:00:00+09:00'), label: '2027년 1~6월 기준', optionLabel: '2027년 1~6월' },
]

export function getPayrollBasis(id: PayrollBasisId): PayrollBasis {
  return PAYROLL_BASES.find(basis => basis.id === id)!
}

/** 지금 시기의 급여 기준. 등록되지 않은 시기에는 마지막으로 등록한 기준을 쓰고, 화면은 오래된 기준임을 함께 알린다. */
export function getPhasePayrollBasis(phase: PolicyPhase): PayrollBasis {
  return getPayrollBasis(phase === '2026' ? '2026' : '2027H1')
}
export function isPayrollBasisOutdated(phase: PolicyPhase): boolean {
  return phase === '2027H2' || phase === 'after2027'
}

/** 최저임금·원천징수처럼 연 단위로 적용하는 기준의 연도. */
export function getPhaseYear(phase: PolicyPhase): PolicyYear {
  return phase === '2026' ? 2026 : 2027
}
export function isPolicyYearOutdated(phase: PolicyPhase): boolean {
  return phase === 'after2027'
}
export const POLICY_YEARS: readonly PolicyYear[] = [2026, 2027]
/** 연 단위 기준의 계산일. 2026년은 기존 기본 기준일과 같다. */
export function getYearAsOf(year: PolicyYear): Date {
  return PAYROLL_BASES.find(basis => basis.year === year)!.asOf
}
