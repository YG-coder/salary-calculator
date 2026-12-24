import { TAX_YEAR_AS_OF } from '../policyYear'

export interface LongTermCareRatePeriod {
  startDate: string
  endExclusive: string
  incomeRatePerMillion: number
  healthRatePer10000: number
  healthPremiumNumerator: number
  healthPremiumDenominator: number
  source: string
  /** 정부 의결 기준이고 공포문을 아직 확인하지 못했으면 true. 공포문을 확인해 이 줄을 지우면 화면 안내도 사라진다. */
  awaitingPromulgation?: true
}

/**
 * 기간은 "보험료 월분" 기준이다. 급여 지급일·정산 실행일·법 시행일(2026-11-27)로 고르지 않는다.
 * 2026년 1~10월분은 기존 비율(무한소수)을 보존한다. 2026년 11월분부터는 노인장기요양보험법 제9조
 * 개정(법률 제21690호)에 따라 건강보험료율 대비 비율을 소수점 다섯째 자리에서 반올림한 13.14%를 쓴다.
 * 10월분을 뒤늦게 정산해도 10월분 기간을 선택해야 한다(공단 2026-11-11 공지).
 * 2027년 1월분부터는 13.90%(소득 대비 0.9994% ÷ 7.19%를 같은 방식으로 반올림). 2026-12-22 국무회의에서
 * 노인장기요양보험법 시행령 개정안이 의결됐고, 2026-12-24 현재 공포 대기 중이다.
 */
export const LONG_TERM_CARE_RATE_PERIODS: readonly LongTermCareRatePeriod[] = [
  {
    startDate: '2026-01-01T00:00:00+09:00', endExclusive: '2026-11-01T00:00:00+09:00',
    incomeRatePerMillion: 9448, healthRatePer10000: 719,
    healthPremiumNumerator: 9448, healthPremiumDenominator: 71900,
    source: 'https://edi.nhis.or.kr/portal/images/popup/20251204_pop01longdesc.html',
  },
  {
    startDate: '2026-11-01T00:00:00+09:00', endExclusive: '2027-01-01T00:00:00+09:00',
    incomeRatePerMillion: 9448, healthRatePer10000: 719,
    // 0.9448% ÷ 7.19% = 0.131404728…을 소수점 다섯째 자리에서 반올림 → 0.1314.
    healthPremiumNumerator: 1314, healthPremiumDenominator: 10000,
    source: 'https://www.nhis.or.kr/_custom/nhis/_common/board/index/719.do?mode=view&articleNo=11014985',
  },
  {
    startDate: '2027-01-01T00:00:00+09:00', endExclusive: '2028-01-01T00:00:00+09:00',
    incomeRatePerMillion: 9994, healthRatePer10000: 719,
    healthPremiumNumerator: 1390, healthPremiumDenominator: 10000,
    // 보건복지부 2026-10-30 의결: 소득 대비 0.9994%, 건강보험료 대비 13.90%.
    source: 'https://www.mohw.go.kr/gallery.es?act=view&bid=0003&list_no=380579&mid=a10505000000',
    awaitingPromulgation: true,
  },
]

export const MINIMUM_WAGE_PERIODS = [
  {
    startDate: '2026-01-01T00:00:00+09:00', endExclusive: '2027-01-01T00:00:00+09:00',
    hourlyWage: 10320,
    source: 'https://www.minimumwage.go.kr/minWage/policy/decisionMain.do',
  },
  {
    startDate: '2027-01-01T00:00:00+09:00', endExclusive: '2028-01-01T00:00:00+09:00',
    hourlyWage: 10700,
    // 고용노동부고시 제2026-60호(2026-08-05), 2027-01-01~12-31 적용.
    source: 'https://www.minimumwage.go.kr/minWage/policy/decisionMain.do',
  },
] as const

function periodAt<T extends { startDate: string; endExclusive: string }>(periods: readonly T[], date: Date): T {
  const time = date.getTime()
  const period = periods.find(item => time >= Date.parse(item.startDate) && time < Date.parse(item.endExclusive))
  if (!period) throw new RangeError('해당 기준일의 연도별 요율·최저임금 데이터가 없습니다.')
  return period
}

/** 보험료 월분 기준일. 미래 요율 등록은 전체 급여 계산의 지원연도 확대와 별개다. */
export function getLongTermCareRate(date: Date = TAX_YEAR_AS_OF): LongTermCareRatePeriod {
  return periodAt(LONG_TERM_CARE_RATE_PERIODS, date)
}

const koreanYearMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric' })
function koreanYearAndMonth(time: number): [number, number] {
  const parts = koreanYearMonth.formatToParts(new Date(time))
  return [Number(parts.find(part => part.type === 'year')!.value), Number(parts.find(part => part.type === 'month')!.value)]
}

/**
 * 기준일이 속한 장기요양 보험료 월분 구간을 화면용 문구로 만든다. 기본값은 사이트 계산 기준일이다.
 * 예: 2026-12-31 → "장기요양보험료는 2026년 11~12월분 기준".
 */
export function getLongTermCareBasisLabel(date: Date = TAX_YEAR_AS_OF): string {
  const period = getLongTermCareRate(date)
  const [year, firstMonth] = koreanYearAndMonth(Date.parse(period.startDate))
  const [, lastMonth] = koreanYearAndMonth(Date.parse(period.endExclusive) - 1)
  const months = firstMonth === 1 && lastMonth === 12 ? '' : firstMonth === lastMonth ? ` ${firstMonth}월분` : ` ${firstMonth}~${lastMonth}월분`
  return `장기요양보험료는 ${year}년${months || '분'} 기준`
}

/** 기본 계산일(12월 31일) 화면에 함께 보여 주는 장기요양 월분 안내. 국민연금 상·하한의 7~12월 안내와 별개다. */
export const LONG_TERM_CARE_BASIS_LABEL = getLongTermCareBasisLabel()

/** 법정 적용기간의 시간급. 기본값은 사이트 계산 기준연도이며 실제 오늘 날짜가 아니다. */
export function getMinimumHourlyWage(date: Date = TAX_YEAR_AS_OF): number {
  return periodAt(MINIMUM_WAGE_PERIODS, date).hourlyWage
}
