import { describe, expect, it } from 'vitest'
import { calculateLongTermCare } from '../insurancePremiums'
import { calculateSalary } from '../salary'
import { calculateSocialInsurance, calculatePayrollTax } from '../calculators'
import { calculateEmployerCost } from '../employerCost'

// 공단 2026 EDI 안내: 건강보험료 × 0.9448% / 7.19% (2026년 1~10월분).
// https://edi.nhis.or.kr/portal/images/popup/20251204_pop01longdesc.html
// 2026-10-14 공단 직장 모의계산 공개 조회의 실행 결과도 아래 10월분 4건과 일치했다.
// https://www.nhis.or.kr/nhis/minwon/retrieveJobCalcView.do
// 2026-12-02 변경: 공단 2026-11-11 공지에 따라 11월분부터 13.14%(다섯째 자리 반올림)를 쓴다.
// 기본 기준일(12월 31일)은 11~12월분이므로 50,380원 사례의 기대값이 6,620 → 6,610원으로 바뀌었고,
// 기존 기대값은 10월분 날짜를 명시한 사례로 남겼다.
// https://www.nhis.or.kr/_custom/nhis/_common/board/index/719.do?mode=view&articleNo=11014985
const OCTOBER = new Date('2026-10-31T12:00:00+09:00')
const DEFAULT_BASIS = undefined
describe('장기요양보험 법정 비율과 10원 절사', () => {
  it.each([
    ['10월분', OCTOBER, 1_391_000, 50_000, 6_570],
    ['10월분', OCTOBER, 2_781_700, 100_000, 13_140],
    ['10월분', OCTOBER, 5_563_300, 200_000, 26_280],
    ['10월분', OCTOBER, 1_401_500, 50_380, 6_620],
    ['기본 기준일(11~12월분)', DEFAULT_BASIS, 1_391_000, 50_000, 6_570],
    ['기본 기준일(11~12월분)', DEFAULT_BASIS, 2_781_700, 100_000, 13_140],
    ['기본 기준일(11~12월분)', DEFAULT_BASIS, 5_563_300, 200_000, 26_280],
    ['기본 기준일(11~12월분)', DEFAULT_BASIS, 1_401_500, 50_380, 6_610],
  ] as const)('%s: 과세 월급 %i원의 건강보험 %i원·장기요양 %i원은 모든 경로에서 같다', (_label, asOf, monthlyGross, expectedHealth, expectedLongTerm) => {
    const salary = calculateSalary({ annualSalary: monthlyGross * 12, nonTaxable: 0, dependents: 1 }, asOf)
    const social = calculateSocialInsurance({ monthlyGross }, asOf)
    const payroll = calculatePayrollTax({ monthlyGross }, asOf)
    const employer = calculateEmployerCost({ annualSalary: monthlyGross * 12, employerEmploymentRate: 0.0115, industrialAccidentRate: 0.007 }, asOf)
    expect(salary.breakdown.healthInsurance).toBe(expectedHealth)
    expect(salary.breakdown.longTermCare).toBe(expectedLongTerm)
    expect(social.longTermCare).toBe(expectedLongTerm)
    expect(social.employerLongTerm).toBe(expectedLongTerm)
    expect(payroll.longTermCare).toBe(expectedLongTerm)
    expect(employer.employeeDeduction.longTermCare).toBe(expectedLongTerm)
    expect(employer.employerBurden.longTermCare).toBe(expectedLongTerm)
  })

  it('건강보험 50,380원: 10월분은 반올림 전 비율로 6,620원, 11~12월분은 13.14%로 6,610원이다', () => {
    expect(calculateLongTermCare(50_380, OCTOBER)).toBe(6_620)
    expect(calculateLongTermCare(50_380)).toBe(6_610)
  })

  it.each([[49_990, 6_560], [50_000, 6_570], [50_010, 6_570]])('건강보험 %i원은 장기요양 %i원으로 정상 절사한다', (health, expected) => {
    expect(calculateLongTermCare(health)).toBe(expected)
  })
})
