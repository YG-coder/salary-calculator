import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { calculateSalary } from '../salary'
import { calculatePayrollTax } from '../calculators'
import { calculateReverseSalary } from '../reverseSalary'
import { calculateBonusWithholding } from '../bonusWithholding'
import { getPayrollBasis, getPolicyPhase, msUntilNextPhase } from '../policyYear'
import { getEmploymentIncreaseIfRaised, getPolicyFigures, listPendingPolicies } from '../policyFigures'
import { LONG_TERM_CARE_RATE_PERIODS } from '../policy/annualRates'
import { subscribePolicyPhase } from '../policyClock'
import { uiHarness, visibleCopy } from '../uiHarness.test-support'
import { AppliedBasisNotice, HealthLimitHold } from '@/components/policy/BasisPicker'
import BonusForm from '@/components/calculator/BonusForm'
import ComparisonForm from '@/components/calculator/ComparisonForm'
import EmployerCostForm from '@/components/calculator/EmployerCostForm'
import PayrollTaxPage from '@/app/payroll-tax-calculator/page'
import SocialInsurancePage from '@/app/social-insurance-calculator/page'
import WeeklyHolidayPage from '@/app/weekly-holiday-pay-calculator/page'

/**
 * 2027년 기준 회귀 테스트. 기대 금액은 앱 함수가 아니라 고시·법령의 값으로 손계산해 고정했다.
 * 근거와 계산 과정: docs/2027-policy-registration.md
 */
const JAN = new Date('2027-01-01T00:00:00+09:00')
const seoul = (value: string) => Date.parse(`${value}+09:00`)

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('2027년 1~6월 급여 금액', () => {
  it('연봉 5,000만원: 연금 5%·건강 3.595%·요양 13.90%·고용 0.9%', () => {
    // 월 4,166,666원. 연금은 천원 미만을 버린 4,166,000 × 5% = 208,300
    const result = calculateSalary({ annualSalary: 50_000_000, nonTaxable: 0, dependents: 1 }, JAN)
    expect(result.breakdown).toMatchObject({
      nationalPension: 208_300, healthInsurance: 149_790, longTermCare: 20_820, employment: 37_490, incomeTax: 217_320, localTax: 21_730,
    })
    expect(result.monthlyNet).toBe(3_511_216)
  })
  it('국민연금 상한 659만원은 2027년 6월까지 이어진다', () => {
    // 6,590,000 × 5% = 329,500
    const result = calculateSalary({ annualSalary: 120_000_000, nonTaxable: 0, dependents: 1 }, new Date('2027-06-30T23:59:59+09:00'))
    expect(result.breakdown.nationalPension).toBe(329_500)
  })
  it('기준일을 넘기지 않으면 언제 실행해도 2026년 값이다', () => {
    vi.useFakeTimers(); vi.setSystemTime(JAN)
    expect(calculateSalary({ annualSalary: 50_000_000, nonTaxable: 0, dependents: 1 }).monthlyNet).toBe(3_522_776)
  })
  it('역산 결과를 다시 넣으면 같은 실수령액이고, 1만원 낮추면 목표에 못 미친다', () => {
    const input = { nonTaxable: 200_000, dependents: 1 }
    const reverse = calculateReverseSalary({ targetMonthlyNet: 3_000_000, ...input }, JAN)
    const net = (annualSalary: number) => calculateSalary({ annualSalary, ...input }, JAN).monthlyNet
    expect(net(reverse.requiredAnnualSalary)).toBe(reverse.result.monthlyNet)
    expect(net(reverse.requiredAnnualSalary)).toBeGreaterThanOrEqual(3_000_000)
    expect(net(reverse.requiredAnnualSalary - 10_000)).toBeLessThan(3_000_000)
  })
})

describe('확정되지 않은 항목', () => {
  it('고용보험은 현행 0.9%로 계산하고 1.0%가 되면 늘어날 금액을 따로 알린다', () => {
    // 3,000,000 × 0.9% = 27,000 / × 1.0% = 30,000
    expect(calculatePayrollTax({ monthlyGross: 3_000_000, nonTaxable: 0, dependents: 1 }, JAN).employment).toBe(27_000)
    expect(getEmploymentIncreaseIfRaised(3_000_000, JAN)).toEqual({ currentRateLabel: '0.9%', proposedRateLabel: '1.0%', increase: 3_000 })
    expect(getEmploymentIncreaseIfRaised(3_000_000, getPayrollBasis('2026').asOf)).toBeNull()
  })
  it('건강보험 상·하한에 걸리는 2027년 급여만 미확정으로 표시한다', () => {
    const flag = (monthlyGross: number, asOf: Date) => calculatePayrollTax({ monthlyGross, nonTaxable: 0, dependents: 1 }, asOf).healthLimitUnconfirmed ?? false
    // 상한 4,591,740 ÷ 3.595% ≈ 127,725,730원
    expect(flag(127_000_000, JAN)).toBe(false)
    expect(flag(128_000_000, JAN)).toBe(true)
    expect(flag(128_000_000, getPayrollBasis('2026').asOf)).toBe(false)
  })
  it('빌드 로그에 남길 항목은 2027년에만 있다', () => {
    expect(listPendingPolicies(getPayrollBasis('2026'))).toEqual([])
    expect(listPendingPolicies(getPayrollBasis('2027H1'))).toHaveLength(3)
  })
  it('안내 문구의 요율이 2027년 값이다', () => {
    expect(getPolicyFigures(getPayrollBasis('2027H1'))).toMatchObject({
      pensionRateLabel: '5.00%', pensionTotalRateLabel: '10.0%', pensionMaxEmployee: 329_500, longTermCareRateLabel: '13.90%', minimumHourlyWage: 10_700,
    })
  })
})

describe('한국시간 전환', () => {
  it.each([
    ['2026-12-31T23:59:59', '2026'], ['2027-01-01T00:00:00', '2027H1'], ['2027-01-01T00:00:01', '2027H1'],
    ['2027-06-30T23:59:59', '2027H1'], ['2027-07-01T00:00:00', '2027H2'],
    ['2027-12-31T23:59:59', '2027H2'], ['2028-01-01T00:00:00', 'after2027'],
  ])('%s → %s', (time, phase) => expect(getPolicyPhase(seoul(time))).toBe(phase))

  it('다음 전환까지 남은 시간을 센다', () => {
    expect(msUntilNextPhase(seoul('2026-12-31T23:59:59'))).toBe(1_000)
    expect(msUntilNextPhase(seoul('2028-01-01T00:00:00'))).toBeNull()
  })

  it('열어 둔 페이지는 자정에, 멈췄던 탭은 돌아올 때 알리고 정리하면 멈춘다', () => {
    vi.useFakeTimers(); vi.setSystemTime(seoul('2026-12-31T23:59:50'))
    const win = new EventTarget(); const doc = new EventTarget()
    vi.stubGlobal('window', win); vi.stubGlobal('document', doc)
    const phases: string[] = []
    const stop = subscribePolicyPhase(() => phases.push(getPolicyPhase()))
    vi.advanceTimersByTime(9_999); expect(phases).toEqual([])
    vi.advanceTimersByTime(1); expect(phases).toEqual(['2027H1'])
    vi.setSystemTime(seoul('2027-07-01T09:00:00'))
    doc.dispatchEvent(new Event('visibilitychange')); expect(phases.at(-1)).toBe('2027H2')
    win.dispatchEvent(new Event('pageshow')); expect(phases).toHaveLength(3)
    stop()
    vi.advanceTimersByTime(3_600_000); win.dispatchEvent(new Event('focus'))
    expect(phases).toHaveLength(3)
  })
})

describe('화면의 자동 기준과 직접 고른 기준', () => {
  it.each([['근로소득 원천징수', PayrollTaxPage, '2,618,380원'], ['4대보험', SocialInsurancePage, '5.00%']])('%s: 새해에 문구와 예시가 바뀐다', (_name, Page, needle) => {
    const view = uiHarness(Page)
    expect(view.html()).toContain('2026년 7~12월 기준')
    view.setPhase('2027H1')
    const html = view.html()
    expect(html).toContain('2027년 1~6월 기준')
    expect(html).toContain(needle)
    expect(html).not.toContain('4.75%')
  })
  it('주휴수당 최저시급이 새해에 10,700원으로 바뀐다', () => {
    const view = uiHarness(WeeklyHolidayPage)
    expect(view.html()).toContain('10,320')
    view.setPhase('2027H1')
    expect(view.html()).toContain('10,700')
  })
  it('직접 고른 기준은 새해가 되어도 유지되고, 오늘 날짜에 맞추면 다시 따라간다', () => {
    const view = uiHarness(PayrollTaxPage)
    const choose = (id: '2026' | '2027H1' | null) => (view.props('PayrollBasisPicker') as { onChoose: (id: unknown) => void }).onChoose(id)
    choose('2026')
    view.setPhase('2027H1')
    expect(view.html()).toContain('2026년 7~12월 기준')
    choose(null)
    expect(view.html()).toContain('2027년 1~6월 기준')
  })
  it('등록 기간이 지나면 오래된 기준임을 알린다', () => {
    expect(uiHarness(PayrollTaxPage, { phase: '2027H1' }).html()).not.toContain('아직 등록되지 않았습니다')
    expect(uiHarness(PayrollTaxPage, { phase: '2027H2' }).html()).toContain('아직 등록되지 않았습니다')
  })
})

it('화면 코드는 급여 계산 함수를 기준일 없이 부르지 않는다', () => {
  // 기준일을 빠뜨리면 새해에도 2026년 값이 나온다. 이름만으로 찾으므로 새 화면을 만들어도 검사된다.
  const engines = ['calculateSalary', 'calculatePayrollTax', 'calculateSocialInsurance', 'calculateReverseSalary', 'compareSalaries', 'calculateEmployerCost', 'calculateBonusWithholding', 'calcSimplifiedWithholdingTax']
  const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.tsx') ? [path] : []
  })
  const missing: string[] = []
  let calls = 0
  for (const path of [...files('src/app'), ...files('src/components')]) {
    const source = readFileSync(path, 'utf8')
    for (const match of source.matchAll(new RegExp(`\\b(${engines.join('|')})\\(`, 'g'))) {
      let depth = 1; let i = match.index + match[0].length; let topLevelCommas = 0; const start = i
      for (; depth > 0; i++) {
        if ('([{'.includes(source[i])) depth++
        else if (')]}'.includes(source[i])) depth--
        else if (source[i] === ',' && depth === 1 && source.slice(i + 1).trimStart()[0] !== ')') topLevelCommas++
      }
      calls++
      if (topLevelCommas === 0) missing.push(`${path}: ${match[1]}(${source.slice(start, start + 40)}…`)
    }
  }
  expect(calls).toBeGreaterThan(8)
  expect(missing).toEqual([])
})

it('상여 원천징수는 2027년에도 현행 별표2로 계산하고 고용보험만 현행 요율을 쓴다', () => {
  const input = { bonusAmount: 5_000_000, monthlyPay: 3_000_000, periodType: 'withPeriod' as const, periodMonths: 12, dependents: 1 }
  const before = calculateBonusWithholding(input, getPayrollBasis('2026').asOf)
  expect(calculateBonusWithholding(input, JAN)).toMatchObject({ incomeTax: before.incomeTax, localTax: before.localTax, employmentInsurance: 45_000 })
})

describe('안내 문구 (2026-12-24 보완)', () => {
  const text = (html: string) => visibleCopy(html).replace(/\s+/g, ' ')
  const pages = [PayrollTaxPage, SocialInsurancePage, ComparisonForm, EmployerCostForm] as const

  it('4대보험: 건강보험에도 월 보험료 상·하한이 있다고 설명한다 (국민건강보험법 시행령 제32조)', () => {
    for (const phase of ['2026', '2027H1'] as const) {
      const copy = text(uiHarness(SocialInsurancePage, { phase }).html())
      expect(copy).toContain('건강보험은 월 보험료에 상·하한이 적용됩니다. 장기요양보험료는 건강보험료를 기준으로 계산합니다.')
      expect(copy).toContain('상한까지 증가')
      expect(copy).not.toContain('국민연금만 기준소득월액 상·하한이 적용')
    }
  })

  it('보류 안내는 상·하한에 걸렸다고 단정하지 않는다. 보류 범위는 그대로다', () => {
    const copy = text(uiHarness(() => HealthLimitHold({ year: 2027 })).html())
    expect(copy).toContain('상·하한에 따라 계산 결과가 달라질 수 있는 구간입니다. 2027년 건강보험료 상·하한 고시를 확인한 뒤')
    expect(copy).not.toMatch(/걸립니다|10%/)
    for (const page of pages) {
      const picker = text(uiHarness(page, { phase: '2027H1' }).html())
      expect(picker).toContain('상·하한에 따라 결과가 달라질 수 있는 급여는 계산을 보류합니다')
      expect(picker).not.toContain('상·하한에 걸리는')
    }
    // 요율 적용 보험료 10,780 / 11,080 / 11,090원. 직전 근로자 하한은 10,080원이다.
    const held = (monthlyGross: number) => calculatePayrollTax({ monthlyGross, nonTaxable: 0, dependents: 1 }, JAN).healthLimitUnconfirmed ?? false
    expect([300_000, 308_480, 308_490, 130_000_000].map(held)).toEqual([true, true, false, true])
  })

  it('장기요양 의결 기준 안내는 2027년에만, 등록된 비율로 나온다', () => {
    const notice = (year: 2026 | 2027, longTermCare?: boolean) => text(uiHarness(() => AppliedBasisNotice({
      label: '', asOf: getPayrollBasis(year === 2026 ? '2026' : '2027H1').asOf, monthlyTaxable: 3_000_000, longTermCare,
    })).html())
    expect(notice(2027)).toContain('장기요양보험료는 2027년 정부 의결 기준인 건강보험료의 13.90%로 계산했습니다. 최종 공포 내용에 따라 달라질 수 있습니다.')
    expect(notice(2027, false)).not.toContain('장기요양')
    expect(notice(2026)).not.toMatch(/의결|공포|인상안/)
    for (const page of pages) {
      expect(text(uiHarness(page, { phase: '2027H1' }).html())).toContain('정부 의결 기준(건강보험료의 13.90%)')
      expect(text(uiHarness(page, { phase: '2026' }).html())).not.toMatch(/의결 기준|공포문/)
    }
    // 상여 원천징수에는 장기요양보험료가 없다.
    expect(text(uiHarness(BonusForm, { phase: '2027H1' }).html())).not.toContain('장기요양')
  })

  it('공포를 확인해 표시를 지우면 장기요양 안내만 사라진다', () => {
    const period = LONG_TERM_CARE_RATE_PERIODS.find(item => item.awaitingPromulgation)!
    expect(period.startDate).toBe('2027-01-01T00:00:00+09:00')
    delete (period as { awaitingPromulgation?: true }).awaitingPromulgation
    try {
      const copy = text(uiHarness(PayrollTaxPage, { phase: '2027H1' }).html())
      expect(copy).not.toMatch(/의결 기준|공포문/)
      expect(copy).toContain('고용보험: 현행 요율로 계산합니다')
    } finally { (period as { awaitingPromulgation?: true }).awaitingPromulgation = true }
  })
})
