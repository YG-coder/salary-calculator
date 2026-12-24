import { describe, expect, it } from 'vitest'
import { calculateLongTermCare } from '../insurancePremiums'
import { getLongTermCareRate, getLongTermCareBasisLabel, LONG_TERM_CARE_BASIS_LABEL } from '../policy/annualRates'
import { TAX_YEAR_AS_OF, TAX_YEAR_AS_OF_LABEL } from '../policyYear'
import { calculateSalary } from '../salary'
import { calculateSocialInsurance, calculatePayrollTax } from '../calculators'
import { calculateEmployerCost } from '../employerCost'
import { compareSalaries } from '../salaryComparison'
import { calculateReverseSalary } from '../reverseSalary'
import { uiHarness, visibleCopy } from '../uiHarness.test-support'

// 2026년 장기요양보험료의 "보험료 월분" 경계.
// 근거: 노인장기요양보험법 제9조 개정(법률 제21690호, 2026-11-27 시행)과 공단 2026-11-11 공지
// "2026년 11월 보험료부터 반영(연말·퇴직정산 시 2026년 10월 보험료까지는 기존 산식)".
// https://www.nhis.or.kr/_custom/nhis/_common/board/index/719.do?mode=view&articleNo=11014985
// 기대값은 구현을 호출하지 않고 BigInt 정수 산술로 만든다.
const untilOctober = (health: number) => Number(BigInt(health) * BigInt(9448) / BigInt(719000)) * 10 // 0.9448%/7.19%
const fromNovember = (health: number) => Number(BigInt(health) * BigInt(1314) / BigInt(100000)) * 10 // 13.14%
const year2027 = (health: number) => Number(BigInt(health) * BigInt(139) / BigInt(10000)) * 10 // 13.90%

const kst = (text: string) => new Date(`${text}+09:00`)
const OCT_START = kst('2026-10-01T00:00:00')
const OCT_END = kst('2026-10-31T23:59:59.999')
const NOV_START = kst('2026-11-01T00:00:00')
const LAW_EVE = kst('2026-11-26T23:59:59.999')
const LAW_DAY = kst('2026-11-27T00:00:00')
const DEC_END = kst('2026-12-31T23:59:59.999')
const JAN_2027 = kst('2027-01-01T00:00:00')

// 월 과세급여 2,504,312원·비과세 0원 → 건강보험료 90,030원 (2,504,312 × 3.595% = 90,030.02)
const MONTHLY = 2_504_312
const ANNUAL = MONTHLY * 12
const HEALTH = 90_030

describe('장기요양 보험료 월분 경계 (2026년 10월분 | 11월분)', () => {
  it('건강보험료 90,030원: 10월분 11,830원, 11·12월분 11,820원, 2027년 1월분 12,510원', () => {
    expect(untilOctober(HEALTH)).toBe(11_830)
    expect(fromNovember(HEALTH)).toBe(11_820)
    expect(year2027(HEALTH)).toBe(12_510)
    expect(calculateLongTermCare(HEALTH, OCT_START)).toBe(11_830)
    expect(calculateLongTermCare(HEALTH, OCT_END)).toBe(11_830)
    expect(calculateLongTermCare(HEALTH, NOV_START)).toBe(11_820)
    expect(calculateLongTermCare(HEALTH, DEC_END)).toBe(11_820)
    expect(calculateLongTermCare(HEALTH, JAN_2027)).toBe(12_510)
    expect(calculateLongTermCare(HEALTH, kst('2026-01-01T00:00:00'))).toBe(11_830)
  })

  it('경계는 11월 보험료분의 시작(11월 1일)이며 법 시행일(11월 27일)이 아니다', () => {
    expect(calculateLongTermCare(HEALTH, LAW_EVE)).toBe(11_820)
    expect(calculateLongTermCare(HEALTH, LAW_DAY)).toBe(11_820)
    expect(getLongTermCareRate(OCT_END).healthPremiumDenominator).toBe(71_900)
    expect(getLongTermCareRate(NOV_START).healthPremiumNumerator).toBe(1_314)
    expect(getLongTermCareRate(NOV_START).healthPremiumDenominator).toBe(10_000)
    expect(getLongTermCareRate(LAW_EVE)).toBe(getLongTermCareRate(LAW_DAY))
    // 소득 대비 법정 요율(0.9448%)은 2026년 내내 같다.
    expect(getLongTermCareRate(OCT_END).incomeRatePerMillion).toBe(9_448)
    expect(getLongTermCareRate(DEC_END).incomeRatePerMillion).toBe(9_448)
  })

  it('기본 기준일(12월 31일)은 11~12월분이고, 프로그램 실행일과 무관하다', () => {
    expect(TAX_YEAR_AS_OF.toISOString()).toBe('2026-12-31T03:00:00.000Z')
    expect(calculateLongTermCare(HEALTH)).toBe(11_820)
    // 10월분을 뒤늦게 정산해도 호출부가 10월분 기준일을 넘기면 기존 산식이 적용된다.
    expect(calculateLongTermCare(HEALTH, OCT_END)).toBe(11_830)
  })

  it('건강보험료 0~719,000원(10원 단위) 71,901개 중 12,217개가 10원씩 달라진다', () => {
    let count = 0
    let different = 0
    let first = -1
    for (let health = 0; health <= 719_000; health += 10) {
      count += 1
      const before = untilOctober(health)
      const after = fromNovember(health)
      if (calculateLongTermCare(health, OCT_END) !== before) throw new Error(`10월분 건보료 ${health}`)
      if (calculateLongTermCare(health, NOV_START) !== after) throw new Error(`11월분 건보료 ${health}`)
      if (calculateLongTermCare(health, DEC_END) !== after) throw new Error(`12월분 건보료 ${health}`)
      if (before !== after) {
        if (before - after !== 10) throw new Error(`차이가 10원이 아님: 건보료 ${health}`)
        if (first < 0) first = health
        different += 1
      }
    }
    expect(count).toBe(71_901)
    expect(different).toBe(12_217)
    expect(first).toBe(4_490) // 590원 → 580원
  }, 30_000)
})

describe('여섯 계산 경로가 같은 월분 기준을 쓴다 (월 과세급여 2,504,312원)', () => {
  const dates = [
    ['10월 말', OCT_END, 11_830],
    ['11월 초', NOV_START, 11_820],
    ['12월 말', DEC_END, 11_820],
  ] as const

  it.each(dates)('%s: 연봉·급여 원천징수·4대보험·사업주 인건비·연봉 비교의 장기요양', (_label, asOf, expected) => {
    const salary = calculateSalary({ annualSalary: ANNUAL, nonTaxable: 0, dependents: 1 }, asOf)
    const payroll = calculatePayrollTax({ monthlyGross: MONTHLY, nonTaxable: 0, dependents: 1 }, asOf)
    const social = calculateSocialInsurance({ monthlyGross: MONTHLY }, asOf)
    const employer = calculateEmployerCost({ annualSalary: ANNUAL, employerEmploymentRate: 0.0115, industrialAccidentRate: 0.007 }, asOf)
    const comparison = compareSalaries({ annualSalaryA: ANNUAL, annualSalaryB: ANNUAL + 12_000_000, nonTaxable: 0, dependents: 1 }, asOf)
    expect(salary.breakdown.healthInsurance).toBe(HEALTH)
    expect(salary.breakdown.longTermCare).toBe(expected)
    expect(payroll.healthInsurance).toBe(HEALTH)
    expect(payroll.longTermCare).toBe(expected)
    expect(social.longTermCare).toBe(expected)
    expect(social.employerLongTerm).toBe(expected)
    expect(employer.employeeDeduction.longTermCare).toBe(expected)
    expect(employer.employerBurden.longTermCare).toBe(expected)
    expect(comparison.a.breakdown.longTermCare).toBe(expected)
  })

  it('정방향 계산은 10월분과 11월분 사이에 장기요양과 연동 합계·실수령액만 10원 달라진다', () => {
    const before = calculateSalary({ annualSalary: ANNUAL, nonTaxable: 0, dependents: 1 }, OCT_END)
    const after = calculateSalary({ annualSalary: ANNUAL, nonTaxable: 0, dependents: 1 }, NOV_START)
    expect({ ...after.breakdown, longTermCare: 0, totalDeduction: 0 }).toEqual({ ...before.breakdown, longTermCare: 0, totalDeduction: 0 })
    expect(before.breakdown.longTermCare - after.breakdown.longTermCare).toBe(10)
    expect(before.breakdown.totalDeduction - after.breakdown.totalDeduction).toBe(10)
    expect(after.monthlyNet - before.monthlyNet).toBe(10)
    expect(after.annualNet - before.annualNet).toBe(120)
    expect(after.monthlyGross).toBe(before.monthlyGross)
    expect(after.flags).toEqual(before.flags)

    const payrollBefore = calculatePayrollTax({ monthlyGross: MONTHLY, nonTaxable: 0, dependents: 1 }, OCT_END)
    const payrollAfter = calculatePayrollTax({ monthlyGross: MONTHLY, nonTaxable: 0, dependents: 1 }, NOV_START)
    expect({ ...payrollAfter, longTermCare: 0, totalDeduction: 0, monthlyNet: 0 }).toEqual({ ...payrollBefore, longTermCare: 0, totalDeduction: 0, monthlyNet: 0 })
    expect(payrollBefore.totalDeduction - payrollAfter.totalDeduction).toBe(10)
    expect(payrollAfter.monthlyNet - payrollBefore.monthlyNet).toBe(10)

    const socialBefore = calculateSocialInsurance({ monthlyGross: MONTHLY, industrialAccidentRate: 0.007 }, OCT_END)
    const socialAfter = calculateSocialInsurance({ monthlyGross: MONTHLY, industrialAccidentRate: 0.007 }, NOV_START)
    const socialMask = { longTermCare: 0, employerLongTerm: 0, totalEmployee: 0, totalEmployer: 0 }
    expect({ ...socialAfter, ...socialMask }).toEqual({ ...socialBefore, ...socialMask })
    expect(socialBefore.totalEmployee - socialAfter.totalEmployee).toBe(10)
    expect(socialBefore.totalEmployer - socialAfter.totalEmployer).toBe(10)

    const employerBefore = calculateEmployerCost({ annualSalary: ANNUAL, employerEmploymentRate: 0.0115, industrialAccidentRate: 0.007 }, OCT_END)
    const employerAfter = calculateEmployerCost({ annualSalary: ANNUAL, employerEmploymentRate: 0.0115, industrialAccidentRate: 0.007 }, NOV_START)
    expect(employerBefore.employerBurden.total - employerAfter.employerBurden.total).toBe(10)
    expect({ ...employerAfter.employerBurden, longTermCare: 0, total: 0 }).toEqual({ ...employerBefore.employerBurden, longTermCare: 0, total: 0 })
  })

  it.each(dates)('%s: 목표 실수령액 역산 결과를 정방향 계산에 다시 넣으면 목표를 충족하는 최소 연봉이다', (_label, asOf) => {
    for (const targetMonthlyNet of [2_233_010, 2_233_020, 3_000_000, 5_000_000]) {
      const reverse = calculateReverseSalary({ targetMonthlyNet, nonTaxable: 0, dependents: 1 }, asOf)
      expect(reverse.reachable).toBe(true)
      const forward = calculateSalary({ annualSalary: reverse.requiredAnnualSalary, nonTaxable: 0, dependents: 1 }, asOf)
      expect(forward).toEqual(reverse.result)
      expect(forward.monthlyNet).toBeGreaterThanOrEqual(targetMonthlyNet)
      const lower = calculateSalary({ annualSalary: reverse.requiredAnnualSalary - 10_000, nonTaxable: 0, dependents: 1 }, asOf)
      expect(lower.monthlyNet).toBeLessThan(targetMonthlyNet)
      expect(forward.breakdown.longTermCare).toBe(
        asOf === OCT_END ? untilOctober(forward.breakdown.healthInsurance) : fromNovember(forward.breakdown.healthInsurance),
      )
    }
  })

  // 2026-12-24 변경: 2027년 1~6월 급여 기준을 등록해, 거부 경계를 등록 기간이 끝나는 7월 1일로 옮겼다.
  it('2027년 13.90%를 급여 계산에도 쓰고, 등록하지 않은 7월은 거부한다', () => {
    expect(calculateLongTermCare(100_000, JAN_2027)).toBe(13_900)
    expect(calculateSalary({ annualSalary: ANNUAL, nonTaxable: 0, dependents: 1 }, JAN_2027).breakdown.longTermCare).toBe(12_510)
    expect(() => calculateSalary({ annualSalary: ANNUAL, nonTaxable: 0, dependents: 1 }, kst('2027-07-01T00:00:00'))).toThrow('2027년 6월 정책 데이터')
    expect(() => calculateLongTermCare(HEALTH, kst('2025-12-31T23:59:59.999'))).toThrow(RangeError)
  })
})

describe('화면 기준 표기', () => {
  it('기본 기준일의 장기요양 안내 문구는 11~12월분이고 국민연금 7~12월 안내는 유지한다', () => {
    expect(LONG_TERM_CARE_BASIS_LABEL).toBe('장기요양보험료는 2026년 11~12월분 기준')
    expect(getLongTermCareBasisLabel(OCT_END)).toBe('장기요양보험료는 2026년 1~10월분 기준')
    expect(getLongTermCareBasisLabel(NOV_START)).toBe('장기요양보험료는 2026년 11~12월분 기준')
    expect(getLongTermCareBasisLabel(JAN_2027)).toBe('장기요양보험료는 2027년분 기준')
    expect(TAX_YEAR_AS_OF_LABEL).toBe('2026년 7~12월 기준')
  })

  it.each([
    'salary-calculator', 'payroll-tax-calculator', 'social-insurance-calculator',
    'employer-cost-calculator', 'salary-comparison-calculator', 'target-salary-calculator', 'salary-table',
  ])('%s 화면에 두 기준 문구가 함께 보인다', async (dir) => {
    const { default: Page } = await import(`../../app/${dir}/page.tsx`)
    const copy = visibleCopy(uiHarness(Page).html())
    expect(copy).toContain('장기요양보험료는 2026년 11~12월분 기준')
    expect(copy).toContain('2026년 7~12월 기준')
  })
})
