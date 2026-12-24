// src/components/calculator/ResultCard.tsx
// 변경사항:
//   1. 고용보험 항목 추가 (breakdown.employment)
//   2. "2024년 기준" 하드코딩 제거 → TAX_YEAR 상수 사용
//   3. 결과 카드 레이아웃 개선: 3-grid (월 실수령 / 연 실수령 / 총 공제)
//   4. 공제 비율 바 시각화 개선

'use client'

import { Fragment } from 'react'
import { formatKRW } from '@/lib/salary'
import type { SalaryResult } from '@/lib/salary'
import { getPolicyFigures } from '@/lib/policyFigures'
import type { PayrollBasis } from '@/lib/policyYear'
import { AppliedBasisNotice } from '@/components/policy/BasisPicker'

interface Props {
  result: SalaryResult
  annualSalary: number
  /** 이 결과를 계산한 기준 */
  basis: PayrollBasis
  /** 월 과세 급여 (비과세 제외) */
  monthlyTaxable: number
}

interface BreakdownRow {
  label: string
  amount: number
  color: string
  barColor: string
  description: string
}

// 좁은 카드에서도 금액을 생략하지 않고 쉼표 뒤에서 줄바꿈할 수 있게 한다.
function formatKRWWrap(value: number) {
  return formatKRW(value).split(',').map((group, i) => (
    <Fragment key={i}>{i > 0 && <>,<wbr /></>}{group}</Fragment>
  ))
}

export default function ResultCard({ result, annualSalary, basis, monthlyTaxable }: Props) {
  const figures = getPolicyFigures(basis)
  const { monthlyGross, monthlyNet, annualNet, annualDeduction, breakdown } = result

  const totalDeductionRate =
    annualSalary > 0
      ? ((annualDeduction / annualSalary) * 100).toFixed(1)
      : '0'

  const rows: BreakdownRow[] = [
    {
      label: '국민연금',
      amount: breakdown.nationalPension,
      color: 'text-violet-600',
      barColor: 'bg-violet-400',
      // 기준소득월액 상·하한에 걸리면 금액이 월 과세소득 × 요율이 아니므로 설명도 그 사실을 따른다(건강보험 행과 같은 정책).
      description: result.flags.pensionCapped
        ? '기준소득월액 상한 적용'
        : result.flags.pensionFloored
          ? '기준소득월액 하한 적용'
          : figures.pensionRateLabel,
    },
    {
      label: '건강보험',
      amount: breakdown.healthInsurance,
      color: 'text-blue-600',
      barColor: 'bg-blue-400',
      // 보수월액보험료 상·하한(보건복지부고시 제2025-222호)에 걸리면 금액이 3.595% 가 아니므로 설명도 그 사실을 따른다.
      description: result.flags.healthInsuranceCapped
        ? '보수월액보험료 상한 적용'
        : result.flags.healthInsuranceFloored
          ? '보수월액보험료 하한 적용'
          : figures.healthRateLabel,
    },
    {
      label: '장기요양',
      amount: breakdown.longTermCare,
      color: 'text-cyan-600',
      barColor: 'bg-cyan-400',
      description: '건보료 기준',
    },
    {
      label: '고용보험',
      amount: breakdown.employment,
      color: 'text-teal-600',
      barColor: 'bg-teal-400',
      description: figures.employmentRateLabel,
    },
    {
      label: '소득세',
      amount: breakdown.incomeTax,
      color: 'text-orange-600',
      barColor: 'bg-orange-400',
      description: '간이세액표 기준',
    },
    {
      label: '지방소득세',
      amount: breakdown.localTax,
      color: 'text-amber-600',
      barColor: 'bg-amber-400',
      description: '소득세×10%',
    },
  ]

  return (
    <div className="space-y-4">
      {/* 월 실수령액 메인 카드 */}
      <div
        className="rounded-2xl p-6 text-white"
        style={{
          background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
          boxShadow: '0 10px 24px -4px rgb(14 165 233 / 0.25)',
        }}
      >
        <p className="text-sky-200 text-xs font-semibold uppercase tracking-widest mb-1">
          월 실수령액
        </p>
        <p className="text-4xl sm:text-5xl font-black tracking-tight tabular-nums leading-none">
          {formatKRW(monthlyNet)}
        </p>
        <div className="mt-4 pt-4 border-t border-white/20 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-sky-100">
          <span>월 세전 {formatKRW(monthlyGross)}</span>
          <span className="hidden sm:inline w-px h-3 bg-sky-400/60" />
          <span>총 공제율 {totalDeductionRate}%</span>
          <span className="hidden sm:inline w-px h-3 bg-sky-400/60" />
          <span>월 공제 {formatKRW(breakdown.totalDeduction)}</span>
        </div>
        <p className="mt-2 text-xs text-sky-100">
          총 공제율은 연 총 공제액을 비과세를 포함한 세전 연봉으로 나눈 값입니다.
        </p>
      </div>

      {/* 연 실수령 + 연 공제 */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <p className="text-xs font-semibold text-slate-500 mb-1.5">연 실수령액</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums">
            {formatKRWWrap(annualNet)}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold text-slate-500 mb-1.5">연 총 공제액</p>
          <p className="text-xl font-bold text-red-600 tabular-nums">
            -{formatKRWWrap(annualDeduction)}
          </p>
        </div>
      </div>

      {/* 월 공제 내역 */}
      <div className="card p-5">
        <h3 className="text-sm font-bold text-slate-700 mb-4">월 공제 내역</h3>

        {/* 비율 바 */}
        <div className="flex h-3 rounded-full overflow-hidden mb-5 gap-[2px]">
          {rows.map((row) => {
            const pct =
              breakdown.totalDeduction > 0
                ? (row.amount / breakdown.totalDeduction) * 100
                : 0
            return (
              <div
                key={row.label}
                className={`${row.barColor} transition-all`}
                style={{ width: `${pct}%`, minWidth: pct > 0 ? '3px' : '0' }}
                title={`${row.label}: ${pct.toFixed(1)}%`}
              />
            )
          })}
        </div>

        <ul className="space-y-2.5">
          {rows.map((row) => (
            <li key={row.label} className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${row.barColor} flex-shrink-0`}
                />
                <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">
                  {row.label}
                </span>
                <span className="text-xs text-slate-500 hidden sm:inline">
                  {row.description}
                </span>
              </div>
              <span className={`text-sm font-bold tabular-nums ${row.color}`}>
                {formatKRW(row.amount)}
              </span>
            </li>
          ))}

          {/* 합계 */}
          <li className="flex items-center justify-between pt-3 border-t border-slate-100">
            <span className="text-sm font-bold text-slate-800">월 합계</span>
            <span className="text-sm font-bold text-red-600 tabular-nums">
              -{formatKRW(breakdown.totalDeduction)}
            </span>
          </li>
        </ul>
      </div>

      <AppliedBasisNotice label={`${basis.label} · ${figures.longTermCareBasisLabel}`} asOf={basis.asOf} monthlyTaxable={monthlyTaxable} />

      {/* 면책 안내 */}
      <p className="text-xs text-slate-500 text-center px-2 leading-relaxed">
        소득세는 국세청 근로소득 간이세액표({basis.year}년 기준) 산식에 따른
        <strong className="font-semibold text-slate-500"> 간이세액표 기준 예상액</strong>이며,
        8세 이상 20세 이하 자녀 세액공제는 미입력 시 0명으로 가정합니다.
        연말정산 결과 및 실제 급여명세서와 다를 수 있으니, 정확한 내용은
        담당 세무사 또는 회사 인사팀에 문의하세요.
      </p>
    </div>
  )
}
