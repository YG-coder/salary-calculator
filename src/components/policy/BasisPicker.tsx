'use client'

import { getEmploymentIncreaseIfRaised, getUnpromulgatedLongTermCareRateLabel } from '@/lib/policyFigures'
import { getProposedEmploymentInsurance, PROPOSED_EMPLOYMENT_INSURANCE } from '@/lib/policy/employmentInsurance'
import { getApplicableHealthPremiumLimits } from '@/lib/constants'
import { formatKRW } from '@/lib/salary'
import { getKoreanYear, PAYROLL_BASES, POLICY_YEARS, type PayrollBasis, type PayrollBasisId, type PolicyYear } from '@/lib/policyYear'

const buttonClass = (selected: boolean) =>
  `flex-1 basis-32 min-w-0 py-2.5 px-2 rounded-xl text-sm font-semibold border transition-all ${selected
    ? 'bg-brand-700 border-brand-600 text-white'
    : 'bg-white border-slate-200 text-slate-600 hover:border-brand-300'}`

function checkedOnLabel(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}년 ${month}월 ${day}일`
}

interface PickerProps<Value> {
  legend: string
  options: readonly { value: Value; label: string }[]
  value: Value
  isAuto: boolean
  onChoose: (value: Value | null) => void
  autoHint: string
  children?: React.ReactNode
}

function Picker<Value extends string | number>({ legend, options, value, isAuto, onChoose, autoHint, children }: PickerProps<Value>) {
  return (
    <fieldset className="min-w-0">
      <legend className="label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(option => (
          <button key={option.value} type="button" aria-pressed={value === option.value}
            onClick={() => onChoose(option.value)} className={buttonClass(value === option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      <p className="hint">
        {isAuto ? autoHint : (
          <>
            직접 고른 기준이라 날짜가 바뀌어도 그대로 유지합니다.{' '}
            <button type="button" onClick={() => onChoose(null)} className="font-semibold text-brand-700 underline">
              오늘 날짜에 맞추기
            </button>
          </>
        )}
      </p>
      {children}
    </fieldset>
  )
}

interface PayrollBasisPickerProps {
  basis: PayrollBasis
  isAuto: boolean
  outdated: boolean
  onChoose: (id: PayrollBasisId | null) => void
}

/** 급여 계산기의 적용 기준 선택. 보험료는 월분, 소득세는 지급일이 기준이라 자동 선택과 다를 수 있다. */
export function PayrollBasisPicker({ basis, isAuto, outdated, onChoose }: PayrollBasisPickerProps) {
  const proposed = getProposedEmploymentInsurance(basis.asOf)
  const healthPending = !getApplicableHealthPremiumLimits(basis.asOf).confirmed
  const longTermCareRate = getUnpromulgatedLongTermCareRateLabel(basis.asOf)
  return (
    <Picker legend="적용 기준" value={basis.id} isAuto={isAuto} onChoose={onChoose}
      options={PAYROLL_BASES.map(item => ({ value: item.id, label: item.optionLabel }))}
      autoHint="오늘 날짜(한국시간)에 맞춘 기준입니다. 보험료는 몇 월분인지에 따라 정해지므로, 1월에 받는 급여라도 12월분 보험료를 떼면 2026년을 고르세요.">
      {outdated && isAuto && (
        <p role="status" className="hint text-amber-700">
          지금 날짜의 기준은 아직 등록되지 않아 {basis.label}으로 계산합니다.
        </p>
      )}
      {(proposed || healthPending || longTermCareRate) && (
        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
          <p className="font-semibold">{basis.year}년에 아직 확정되지 않은 것 ({checkedOnLabel(PROPOSED_EMPLOYMENT_INSURANCE.checkedOn)} 확인)</p>
          <ul className="mt-1 space-y-1">
            {proposed && <li>· 고용보험: 현행 요율로 계산합니다. 근로자 부담을 {(proposed.employeeRate * 100).toFixed(1)}%로 올리는 시행령은 예고만 된 상태입니다.</li>}
            {healthPending && <li>· 건강보험 상·하한: {basis.year}년 고시를 확인하기 전이라, 상·하한에 따라 결과가 달라질 수 있는 급여는 계산을 보류합니다.</li>}
            {longTermCareRate && <li>· 장기요양보험: 정부 의결 기준(건강보험료의 {longTermCareRate})으로 계산합니다. 시행령 공포문은 아직 확인하지 못했습니다.</li>}
          </ul>
        </div>
      )}
    </Picker>
  )
}

interface PolicyYearPickerProps {
  year: PolicyYear
  isAuto: boolean
  outdated: boolean
  legend: string
  onChoose: (year: PolicyYear | null) => void
  autoHint: string
}

export function PolicyYearPicker({ year, isAuto, outdated, legend, onChoose, autoHint }: PolicyYearPickerProps) {
  return (
    <Picker legend={legend} value={year} isAuto={isAuto} onChoose={onChoose} autoHint={autoHint}
      options={POLICY_YEARS.map(value => ({ value, label: `${value}년` }))}>
      {outdated && isAuto && (
        <p role="status" className="hint text-amber-700">지금 연도의 기준은 아직 등록되지 않아 {year}년 기준으로 계산합니다.</p>
      )}
    </Picker>
  )
}

/**
 * 결과 아래에 붙이는 적용 기준. 확정 전 고용보험 인상안이 시행될 때의 차이를 이 입력의 금액으로 보여 준다.
 * 장기요양보험료가 의결 기준이면 함께 알린다. 결과에 장기요양보험료가 없거나 옆 안내와 겹치면 longTermCare={false}로 뺀다.
 */
export function AppliedBasisNotice({ label, asOf, monthlyTaxable, unit = '월', payer = 'employee', longTermCare = true }: {
  label: string
  asOf: Date
  /** 고용보험을 매기는 금액 (월 과세 급여 또는 상여금) */
  monthlyTaxable: number
  unit?: '월' | '이번 상여금에서'
  payer?: 'employee' | 'both'
  longTermCare?: boolean
}) {
  const raised = getEmploymentIncreaseIfRaised(monthlyTaxable, asOf)
  const longTermCareRate = longTermCare ? getUnpromulgatedLongTermCareRateLabel(asOf) : null
  return (
    <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
      <strong className="font-semibold text-slate-700">적용 기준:</strong> {label}
      {raised && (
        <span className="block text-amber-800">
          고용보험은 현행 {raised.currentRateLabel}로 계산했습니다. {raised.proposedRateLabel} 인상안이 1월 1일부터 시행되면{' '}
          {payer === 'both' ? '근로자와 회사가 각각 ' : '근로자 부담이 '}
          {unit} {formatKRW(raised.increase)} {payer === 'both' ? '더 냅니다.' : '늘어납니다.'}
        </span>
      )}
      {longTermCareRate && (
        <span className="block text-amber-800">
          장기요양보험료는 {getKoreanYear(asOf)}년 정부 의결 기준인 건강보험료의 {longTermCareRate}로 계산했습니다. 최종 공포 내용에 따라 달라질 수 있습니다.
        </span>
      )}
    </p>
  )
}

/** 새 건강보험 상·하한 고시가 나와야 금액이 정해지는 입력의 결과 자리 */
export function HealthLimitHold({ year }: { year: number }) {
  return (
    <div role="status" className="card p-5 bg-amber-50 text-amber-900">
      <p className="font-semibold">계산 보류</p>
      <p className="mt-1 text-sm">
        입력한 급여는 건강보험료 상·하한에 따라 계산 결과가 달라질 수 있는 구간입니다. {year}년 건강보험료 상·하한 고시를 확인한 뒤 정확한 금액을 제공하기 위해 계산을 보류합니다.
      </p>
    </div>
  )
}
