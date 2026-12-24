'use client'

// src/components/calculator/CalculatorForm.tsx
// 변경사항:
//   1. 비과세 입력 라벨: "월 비과세" 명시 (이미 월 단위임을 강조)
//   2. 계산 summary 패널 추가 (입력값 요약 표시)
//   3. 부양가족 선택 5명+ 처리 개선
import { parseAmountInput, formatAmountInput } from '@/lib/amountInput'
import { useState, useCallback, useRef } from 'react'
import { useCalculationResult } from '@/hooks/useCalculationResult'
import CalculationNotice from '@/components/calculator/CalculationNotice'
import NonTaxableNotice from '@/components/calculator/NonTaxableNotice'
import { validateNonTaxableInput } from '@/lib/nonTaxableInput'
import { useSearchParams } from 'next/navigation'
import { calculateSalary, formatKRW, type SalaryInput, type SalaryResult } from '@/lib/salary'
import ResultCard from './ResultCard'
import { resolvePrefill, PREFILL_FALLBACK } from '@/lib/homeData'
import { buildSalaryCopyText, writeTextToClipboard } from '@/lib/salaryCopyText'
import { getPayrollBasis, type PayrollBasisId } from '@/lib/policyYear'
import { getEmploymentIncreaseIfRaised } from '@/lib/policyFigures'
import { usePayrollBasis } from '@/components/policy/PolicyPhase'
import { HealthLimitHold, PayrollBasisPicker } from '@/components/policy/BasisPicker'

function formatNumberInput(value: string) { return formatAmountInput(value) }

function parseNumberInput(value: string) { return parseAmountInput(value) }

/**
 * 홈의 연봉별 실수령액 표에서 넘어온 조건을 읽는다.
 *
 * ⚠️ 연봉만 채우면 비과세·부양가족이 폼 기본값으로 남아 홈에서 본 숫자와 달라진다.
 *    표의 전제 전체를 함께 받아야 결과가 일치한다.
 * ⚠️ effect가 아니라 초기 상태로 읽는다. effect에서 setState하면 렌더가 한 번 더 돈다.
 *    값 검증은 resolvePrefill()이 담당한다 (테스트 대상).
 */
interface SalaryFormValues { annualSalary: string; nonTaxable: string; dependents: string; children: string }

/** 계산과 결과 복사가 같은 입력 해석을 쓰도록 한 곳에서 변환한다. */
function toSalaryInput(form: SalaryFormValues): SalaryInput {
  const dependents = Math.max(1, Number(form.dependents) || 1)
  return {
    annualSalary: parseNumberInput(form.annualSalary),
    // nonTaxable 은 월 단위 금액 그대로 전달 (salary.ts 내부에서 ÷12 하지 않음)
    nonTaxable: parseNumberInput(form.nonTaxable),
    dependents,
    childCount8to20: Math.min(Number(form.children) || 0, dependents - 1),
  }
}

function usePrefill() {
  const searchParams = useSearchParams()
  return resolvePrefill((key) => searchParams.get(key))
}

export default function CalculatorForm() {
  const prefill = usePrefill()
  const { basis, isAuto, outdated, setChosen } = usePayrollBasis()
  const [annualSalary, setAnnualSalary] = useState(prefill?.annualSalary ?? PREFILL_FALLBACK.annualSalary)
  const [nonTaxable, setNonTaxable] = useState(prefill?.nonTaxable ?? PREFILL_FALLBACK.nonTaxable)
  const [dependents, setDependents] = useState(prefill?.dependents ?? PREFILL_FALLBACK.dependents)
  const [children, setChildren] = useState(prefill?.children ?? PREFILL_FALLBACK.children)
  const calculationInputs = { annualSalary, nonTaxable, dependents, children, basisId: basis.id }
  const { result, setResult, isStale, submittedInput } =
    useCalculationResult<SalaryResult, typeof calculationInputs>(calculationInputs)
  const [hasCalculated, setHasCalculated] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'copied' | 'manual' | null>(null)
  const copyAttempt = useRef(0)
  // 입력 변경·초기화·재계산마다 호출해 이전 복사 안내와 대체 영역을 지우고, 진행 중인 복사의 결과도 무시한다.
  const resetCopy = useCallback(() => {
    copyAttempt.current += 1
    setCopyStatus(null)
  }, [])

  const handleCalculate = useCallback(() => {
    const salary = parseNumberInput(annualSalary)
    if (!salary || salary < 1_000_000 || validateNonTaxableInput(nonTaxable, Math.floor(salary / 12)).error) return

    resetCopy()
    setResult(calculateSalary(toSalaryInput({ annualSalary, nonTaxable, dependents, children }), basis.asOf))
    setHasCalculated(true)
  }, [annualSalary, nonTaxable, dependents, children, basis, setResult, resetCopy])

  // 복사 문구는 계산 당시 입력 스냅샷과 그 결과에서만 만든다. 결과가 숨겨지면 문구도 없다.
  const submittedBasis = getPayrollBasis((submittedInput?.basisId ?? basis.id) as PayrollBasisId)
  const submittedTaxable = result && submittedInput
    ? Math.max(0, result.monthlyGross - parseNumberInput(submittedInput.nonTaxable)) : 0
  const raised = getEmploymentIncreaseIfRaised(submittedTaxable, submittedBasis.asOf)
  const copyText = result && submittedInput
    ? buildSalaryCopyText(toSalaryInput(submittedInput), result, submittedBasis.label, raised
      ? `고용보험은 현행 ${raised.currentRateLabel} 기준입니다. ${raised.proposedRateLabel} 인상안이 1월 1일부터 시행되면 근로자 부담이 월 ${formatKRW(raised.increase)} 늘어납니다.`
      : undefined)
    : null

  const handleCopy = async () => {
    if (copyText === null) return
    const attempt = ++copyAttempt.current
    setCopyStatus(null)
    const copied = await writeTextToClipboard(copyText)
    // 처리 중 입력 변경·초기화·재계산이 있었다면 이전 결과의 안내를 남기지 않는다.
    if (copyAttempt.current !== attempt) return
    setCopyStatus(copied ? 'copied' : 'manual')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleCalculate()
  }

  const handleReset = () => {
    resetCopy()
    setAnnualSalary('')
    setNonTaxable('')
    setDependents('1')
    setChildren('0')
    setChosen(null)
    setResult(null)
    setHasCalculated(false)
  }

  const salaryNum     = parseNumberInput(annualSalary)
  const nonTaxableNum = parseNumberInput(nonTaxable)
  const nonTaxableValidation = validateNonTaxableInput(nonTaxable, salaryNum >= 1_000_000 ? Math.floor(salaryNum / 12) : null)
  const isValid       = salaryNum >= 1_000_000 && !nonTaxableValidation.error

  return (
    <div className="space-y-6">
      {/* 입력 카드 */}
      <div className="card p-6 space-y-5">
        <h2 className="text-base font-bold text-slate-800">급여 정보 입력</h2>

        <PayrollBasisPicker basis={basis} isAuto={isAuto} outdated={outdated}
          onChoose={(id) => { resetCopy(); setChosen(id) }} />

        {/* 연봉 */}
        <div>
          <label htmlFor="annualSalary" className="label">
            연봉 <span className="text-red-400">*</span>
          </label>
          <div className="relative">
            <input
              id="annualSalary"
              type="text"
              inputMode="numeric"
              placeholder="예: 40,000,000"
              value={annualSalary}
              onChange={(e) => { resetCopy(); setAnnualSalary(formatNumberInput(e.target.value)) }}
              onKeyDown={handleKeyDown}
              className="input-field pr-8"
              autoComplete="off"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm pointer-events-none">
              원
            </span>
          </div>
          <p className="hint">세전 연봉을 입력하세요 (최소 100만원)</p>
        </div>

        {/* 월 비과세 금액 — 라벨에 "월" 강조 */}
        <div>
          <label htmlFor="nonTaxable" className="label">
            월 비과세 금액{' '}
            <span className="text-xs font-normal text-slate-500">(없으면 0 입력)</span>
          </label>
          <div className="relative">
            <input
              id="nonTaxable"
              type="text"
              inputMode="numeric"
              placeholder="예: 200,000"
              value={nonTaxable}
              aria-invalid={Boolean(nonTaxableValidation.error)}
              aria-describedby="non-taxable-feedback"
              onChange={(e) => { resetCopy(); setNonTaxable(formatNumberInput(e.target.value)) }}
              onKeyDown={handleKeyDown}
              className="input-field pr-8"
              autoComplete="off"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm pointer-events-none">
              원/월
            </span>
          </div>
          <p className="hint">
            식대 등 월 비과세 금액 — 4대보험·소득세 산정에서 제외됩니다
          </p>
          <NonTaxableNotice validation={nonTaxableValidation} />
        </div>

        {/* 공제대상가족 수 */}
        <div>
          <label className="label">공제대상가족 수 (본인 포함)</label>
          <div className="flex flex-wrap items-center gap-2">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  resetCopy()
                  setDependents(String(n))
                  setChildren((current) => String(Math.min(Number(current) || 0, n - 1)))
                }}
                className={`flex-1 min-w-12 py-2.5 rounded-xl text-sm font-semibold border transition-all duration-150 ${
                  dependents === String(n)
                    ? 'bg-brand-700 border-brand-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-brand-300 hover:text-brand-800'
                }`}
               aria-pressed={dependents === String(n)}>
                {n}명
              </button>
            ))}
          </div>
          <p className="hint">본인 포함 인원으로 국세청 근로소득 간이세액표를 조회합니다</p>
        </div>

        <div>
          <label className="label">공제대상가족 중 8세 이상 20세 이하 자녀 수</label>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: Math.max(1, Number(dependents) || 1) }, (_, i) => i).map((n) => (
              <button key={n} type="button" onClick={() => { resetCopy(); setChildren(String(n)) }}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold border ${children === String(n) ? 'bg-brand-700 border-brand-600 text-white' : 'bg-white border-slate-200 text-slate-600'}`} aria-pressed={children === String(n)}>
                {n}명
              </button>
            ))}
          </div>
          <p className="hint">배우자·부모 등은 가족 수에만 포함하고, 여기에는 해당 연령의 자녀만 입력하세요</p>
        </div>

        {/* 입력값 요약 (계산 전 미리보기) */}
        {isValid && (
          <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-600 mb-1.5">입력 요약</p>
            <div className="flex justify-between">
              <span>연봉</span>
              <span className="font-medium text-slate-700">{formatKRW(salaryNum)}</span>
            </div>
            <div className="flex justify-between">
              <span>월 세전</span>
              <span className="font-medium text-slate-700">
                {formatKRW(Math.floor(salaryNum / 12))}
              </span>
            </div>
            {nonTaxableNum > 0 && (
              <div className="flex justify-between">
                <span>월 비과세</span>
                <span className="font-medium text-emerald-600">
                  -{formatKRW(nonTaxableNum)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>부양가족</span>
              <span className="font-medium text-slate-700">{dependents}명</span>
            </div>
          </div>
        )}

        {/* 버튼 */}
        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={handleCalculate}
            disabled={!isValid}
            className="btn-primary flex-1 py-3.5 text-base"
          >
            실수령액 계산하기
          </button>
          {hasCalculated && (
            <button
              type="button"
              onClick={handleReset}
              className="px-5 py-3.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              초기화
            </button>
          )}
        </div>
      </div>

      {/* 결과 카드 */}
      <CalculationNotice isStale={isStale} basisChanged={submittedInput !== null && submittedInput.basisId !== basis.id} />

      {result?.flags.healthLimitUnconfirmed && <HealthLimitHold year={submittedBasis.year} />}

      {result && !result.flags.healthLimitUnconfirmed && (
        <div className="animate-slide-up">
          <ResultCard result={result} annualSalary={parseNumberInput(submittedInput?.annualSalary ?? '')}
            basis={submittedBasis} monthlyTaxable={submittedTaxable} />
          {copyText !== null && (
            <div className="card p-5 mt-4 space-y-3">
              <button
                type="button"
                onClick={handleCopy}
                className="w-full px-5 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                결과 복사
              </button>
              <p role="status" className="text-sm text-slate-600 text-center">
                {copyStatus === 'copied' && '복사했습니다'}
                {copyStatus === 'manual' && '자동으로 복사하지 못했습니다. 아래 내용을 직접 선택해 복사해 주세요.'}
              </p>
              {copyStatus === 'manual' && (
                <textarea
                  readOnly
                  value={copyText}
                  rows={12}
                  aria-label="직접 복사할 계산 결과"
                  onFocus={(e) => e.currentTarget.select()}
                  className="block w-full max-w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
