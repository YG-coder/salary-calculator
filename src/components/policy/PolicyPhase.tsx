'use client'

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react'
import { readPolicyPhase, subscribePolicyPhase } from '@/lib/policyClock'
import { getEmploymentInsuranceRate, getProposedEmploymentInsurance } from '@/lib/policy/employmentInsurance'
import { getPolicyFigures } from '@/lib/policyFigures'
import {
  getPayrollBasis, getPhasePayrollBasis, getPhaseYear, isPayrollBasisOutdated, isPolicyYearOutdated,
  type PayrollBasisId, type PolicyPhase, type PolicyYear,
} from '@/lib/policyYear'

export const PolicyPhaseContext = createContext<PolicyPhase>('2026')

/**
 * 서버가 페이지를 만든 시기(initialPhase)로 첫 화면을 맞춘 뒤, 브라우저에서 한국시간 시기를 다시 읽는다.
 * 12월에 만들어진 정적 페이지를 1월에 열어도 새해 기준으로 바뀐다.
 */
export function PolicyPhaseProvider({ initialPhase, children }: { initialPhase: PolicyPhase; children: ReactNode }) {
  const phase = useSyncExternalStore(subscribePolicyPhase, readPolicyPhase, () => initialPhase)
  return <PolicyPhaseContext.Provider value={phase}>{children}</PolicyPhaseContext.Provider>
}

/** 급여 기준: 직접 고르기 전에는 한국시간에 맞춰 바뀌고, 고른 뒤에는 새해가 되어도 유지한다. */
export function usePayrollBasis() {
  const phase = useContext(PolicyPhaseContext)
  const [chosen, setChosen] = useState<PayrollBasisId | null>(null)
  return {
    basis: chosen === null ? getPhasePayrollBasis(phase) : getPayrollBasis(chosen),
    isAuto: chosen === null,
    outdated: isPayrollBasisOutdated(phase),
    setChosen,
  }
}

/** 연 단위 기준(최저임금·상여 원천징수). 규칙은 usePayrollBasis와 같다. */
export function usePolicyYear() {
  const phase = useContext(PolicyPhaseContext)
  const [chosen, setChosen] = useState<PolicyYear | null>(null)
  return {
    year: chosen ?? getPhaseYear(phase),
    isAuto: chosen === null,
    outdated: isPolicyYearOutdated(phase),
    setChosen,
  }
}

/** 선택과 관계없이 지금 시기의 기준. 안내 글과 예시 표에 쓴다. */
export function useCurrentPayrollBasis() {
  return getPhasePayrollBasis(useContext(PolicyPhaseContext))
}
export function useCurrentPolicyYear(): PolicyYear {
  return getPhaseYear(useContext(PolicyPhaseContext))
}

/** 서버 컴포넌트의 문장 안에 넣는 현재 적용 연도 (숫자만) */
export function PolicyYearText() {
  return <>{useCurrentPolicyYear()}</>
}
/** 예: 2026년 7~12월 기준 */
export function BasisLabelText() {
  return <>{useCurrentPayrollBasis().label}</>
}
/** 예: 장기요양보험료는 2026년 11~12월분 기준 */
export function LongTermCareBasisText() {
  return <>{getPolicyFigures(useCurrentPayrollBasis()).longTermCareBasisLabel}</>
}

/** 서버에서 기준별로 만들어 둔 내용 가운데 지금 시기의 것을 보여 준다. */
export function ByPayrollBasis({ nodes }: { nodes: Partial<Record<PayrollBasisId, ReactNode>> }) {
  const { id } = useCurrentPayrollBasis()
  return <>{nodes[id] ?? nodes['2027H1'] ?? nodes['2026']}</>
}

/** 예시 표 아래에 붙이는 안내. 확정 전 인상안이 없으면 아무것도 보이지 않는다. */
export function PendingEmploymentText({ prefix = '' }: { prefix?: string }) {
  const { asOf } = useCurrentPayrollBasis()
  const proposed = getProposedEmploymentInsurance(asOf)
  if (!proposed) return null
  return (
    <>
      {prefix}고용보험은 현행 {(getEmploymentInsuranceRate(asOf) * 100).toFixed(1)}%로 계산했습니다. 근로자 부담을{' '}
      {(proposed.employeeRate * 100).toFixed(1)}%로 올리는 시행령 개정안은 아직 확정되지 않았습니다.
    </>
  )
}

/** 등록된 급여 기준이 끝난 뒤에만 나타나는 안내. 오래된 기준을 현재 기준처럼 보이지 않게 한다. */
export function PayrollBasisExpiredNotice() {
  const phase = useContext(PolicyPhaseContext)
  if (!isPayrollBasisOutdated(phase)) return null
  return (
    <p role="status" className="my-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      지금 날짜의 급여 기준은 아직 등록되지 않았습니다. 이 페이지의 금액은 {getPhasePayrollBasis(phase).label}이며,
      그 뒤에 바뀐 국민연금 상·하한과 보험료율은 반영하지 않았습니다.
    </p>
  )
}
