import { getPhasePayrollBasis, getPhaseYear, getPolicyPhase, PAYROLL_BASES, type PayrollBasis, type PayrollBasisId } from './policyYear'

/**
 * 페이지를 만드는 시점(빌드 또는 재생성)의 기준. 제목·설명·JSON-LD처럼 HTML 머리글에 들어가는 값에 쓴다.
 * 이 값을 쓰는 페이지는 revalidate를 함께 선언해야 새해 뒤에 다시 만들어진다.
 */
export const getServerPhase = () => getPolicyPhase()
export const getServerPolicyYear = () => getPhaseYear(getPolicyPhase())
export const getServerPayrollBasis = () => getPhasePayrollBasis(getPolicyPhase())

/** 지금부터 필요한 기준만 골라 내용을 만든다. 지난 기준은 새해 재생성 뒤 HTML에서 빠진다. */
export function renderByBasis<Node>(render: (basis: PayrollBasis) => Node): Partial<Record<PayrollBasisId, Node>> {
  const from = PAYROLL_BASES.findIndex(basis => basis.id === getServerPayrollBasis().id)
  return Object.fromEntries(PAYROLL_BASES.slice(from).map(basis => [basis.id, render(basis)]))
}
