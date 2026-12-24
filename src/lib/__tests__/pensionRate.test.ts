import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { calculateSocialInsurance } from '../calculators'
import { getPensionRate, getPensionRateForYear, PENSION_RATE_PERIODS, TAX_YEAR } from '../constants'
import { buildFaqJsonLd, buildWebAppJsonLd } from '../jsonld'
import { calculateSalary } from '../salary'

const at = (year: number) => new Date(`${year}-01-01T00:00:00+09:00`)

describe('국민연금 사업장가입자 부담률 법정 스케줄', () => {
  it.each([
    [2025, 0.045],
    [2026, 0.0475],
    [2027, 0.05],
    [2028, 0.0525],
    [2029, 0.055],
    [2030, 0.0575],
    [2031, 0.06],
    [2032, 0.0625],
    [2033, 0.065],
    [2040, 0.065],
  ])('%i년 근로자·사용자 각각 %f', (year, expected) => {
    expect(getPensionRate(at(year))).toBe(expected)
  })

  it('스케줄은 연도 오름차순이며 부담률이 감소하지 않는다', () => {
    for (let i = 1; i < PENSION_RATE_PERIODS.length; i += 1) {
      expect(PENSION_RATE_PERIODS[i].effectiveYear).toBeGreaterThan(
        PENSION_RATE_PERIODS[i - 1].effectiveYear,
      )
      expect(PENSION_RATE_PERIODS[i].employeeRate).toBeGreaterThanOrEqual(
        PENSION_RATE_PERIODS[i - 1].employeeRate,
      )
    }
  })

  it('Vercel의 UTC 환경에서도 한국시간 1월 1일 경계에 새 요율로 전환한다', () => {
    expect(getPensionRate(new Date('2026-12-31T14:59:59Z'))).toBe(0.0475)
    expect(getPensionRate(new Date('2026-12-31T15:00:00Z'))).toBe(0.05)
  })
})

describe('공통 급여 엔진의 국민연금 요율 적용', () => {
  const input = { annualSalary: 36_000_000, nonTaxable: 0, dependents: 1 }

  it('2026년 기존 결과 4.75%를 유지한다', () => {
    expect(calculateSalary(input, at(2026)).breakdown.nationalPension).toBe(142_500)
  })

  // 2026-12-24 변경: 2027년 1~6월 자료를 등록해 5%로 계산한다. 자료가 없는 2028년은 계속 거부한다.
  it('2027년은 5%로 계산하고, 보험·세금 자료가 준비되지 않은 해는 혼합 계산하지 않는다', () => {
    expect(calculateSalary(input, new Date('2027-01-01T00:00:00+09:00')).breakdown.nationalPension).toBe(150_000)
    expect(() => calculateSalary(input, at(2028))).toThrow('정책 데이터로만 계산')
  })

  it('사회보험 계산기의 근로자·사용자 부담에 같은 연도별 요율을 적용한다', () => {
    const result = calculateSocialInsurance({ monthlyGross: 3_000_000 }, at(2026))
    expect(result.nationalPension).toBe(142_500)
    expect(result.employerPension).toBe(142_500)
  })
})

describe('표시 계층과 계산 요율의 일치', () => {
  const displayFiles = [
    'src/app/payroll-tax-calculator/page.tsx',
    'src/app/social-insurance-calculator/page.tsx',
    'src/app/about/page.tsx',
    'src/components/calculator/ResultCard.tsx',
    'src/components/calculator/ContentSection.tsx',
    'src/components/calculator/FaqSection.tsx',
    'src/lib/jsonld.ts',
  ]

  it.each(displayFiles)('%s — 폐기된 고정 국민연금 상수를 표시하지 않는다', (file) => {
    const source = readFileSync(resolve(process.cwd(), file), 'utf8')
    expect(source).not.toContain('RATES.nationalPension')
    expect(source).not.toMatch(/국민연금\s*\(4\.75%\)/)
  })

  it('구조화 데이터의 표시 요율이 명시된 기준연도 계산 요율과 같다', () => {
    const expected = (getPensionRateForYear(TAX_YEAR) * 100).toFixed(2)
    expect(JSON.stringify(buildWebAppJsonLd())).toContain(`국민연금 ${expected}%`)
    expect(JSON.stringify(buildFaqJsonLd())).toContain(`부담율은 ${expected}%`)
  })
})
