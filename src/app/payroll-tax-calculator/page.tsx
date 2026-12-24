'use client'

/**
 * src/app/payroll-tax-calculator/page.tsx
 * 급여 세금 간편 계산기
 */
import { parseAmountInput, formatAmountInput } from '@/lib/amountInput'
import { useState, useCallback } from 'react'
import { useCalculationResult } from '@/hooks/useCalculationResult'
import CalculationNotice from '@/components/calculator/CalculationNotice'
import NonTaxableNotice from '@/components/calculator/NonTaxableNotice'
import { validateNonTaxableInput } from '@/lib/nonTaxableInput'
import { calculatePayrollTax, type PayrollTaxResult } from '@/lib/calculators'
import { formatKRW } from '@/lib/salary'
import { withParticle } from '@/lib/korean'
import { WITHHOLDING_PERCENTAGES, type WithholdingPercentage } from '@/lib/incomeTax'
import { getPayrollBasis, type PayrollBasisId } from '@/lib/policyYear'
import { getPolicyFigures } from '@/lib/policyFigures'
import { PayrollBasisExpiredNotice, usePayrollBasis } from '@/components/policy/PolicyPhase'
import { AppliedBasisNotice, HealthLimitHold, PayrollBasisPicker } from '@/components/policy/BasisPicker'
import { InputCard, ResultHighlight, BreakdownCard, Disclaimer } from '@/components/calculator/CalcCard'
import RelatedCalculators from '@/components/calculator/RelatedCalculators'
import GuideSection from '@/components/calculator/GuideSection'
import FaqAccordion from '@/components/calculator/FaqAccordion'

function formatNum(value: string) { return formatAmountInput(value) }
function parseNum(value: string) { return parseAmountInput(value) }

const RELATED = [
  { href: '/salary-calculator', emoji: '💰', label: '실수령액 계산기', description: '연봉 기준 월 실수령액 계산' },
  { href: '/social-insurance-calculator', emoji: '🏥', label: '4대보험 계산기', description: '4대보험 항목별 상세 계산' },
  { href: '/severance-pay-calculator', emoji: '📦', label: '퇴직금 계산기', description: '근속기간별 퇴직금 산출' },
]

export default function PayrollTaxCalculatorPage() {
  const { basis, isAuto, outdated, setChosen } = usePayrollBasis()
  const figures = getPolicyFigures(basis)
  const [monthlyGross, setMonthlyGross] = useState('')
  const [nonTaxable, setNonTaxable] = useState('')
  const [dependents, setDependents] = useState('1')
  const [children, setChildren] = useState('0')
  const [withholdingPercentage, setWithholdingPercentage] = useState<WithholdingPercentage>(100)
  const calculationInputs = { monthlyGross, nonTaxable, dependents, children, withholdingPercentage, basisId: basis.id }
  const { result, setResult, isStale, submittedInput } =
    useCalculationResult<PayrollTaxResult, typeof calculationInputs>(calculationInputs)

  const handleCalc = useCallback(() => {
    const gross = parseNum(monthlyGross)
    if (!gross || gross < 100_000 || validateNonTaxableInput(nonTaxable, gross).error) return
    setResult(calculatePayrollTax({
      monthlyGross: gross,
      withholdingPercentage,
      nonTaxable: parseNum(nonTaxable),
      dependents: Math.max(1, Number(dependents) || 1),
      childCount8to20: Math.min(Number(children) || 0, Math.max(0, (Number(dependents) || 1) - 1)),
    }, basis.asOf))
  }, [monthlyGross, nonTaxable, dependents, children, withholdingPercentage, basis, setResult])

  const grossNum = parseNum(monthlyGross)
  const nonTaxableValidation = validateNonTaxableInput(nonTaxable, grossNum >= 100_000 ? grossNum : null)
  const isValid = grossNum >= 100_000 && !nonTaxableValidation.error
  const referenceRows = [2_000_000, 3_000_000, 4_000_000, 5_000_000, 7_000_000, 10_000_000].map((gross) => {
    const calculated = calculatePayrollTax({ monthlyGross: gross, nonTaxable: 0, dependents: 1 }, basis.asOf)
    const insurance = calculated.nationalPension + calculated.healthInsurance + calculated.longTermCare + calculated.employment
    return {
      label: `월 ${(gross / 10_000).toLocaleString()}만원`,
      values: [formatKRW(insurance), formatKRW(calculated.incomeTax + calculated.localTax), formatKRW(calculated.monthlyNet)],
    }
  })

  // 공제대상가족의 소득 요건: 소득세법 제50조. 2027년 귀속부터 300만원(근로소득만 있으면 총급여 750만원)으로 오른다(법률 제22151호).
  const familyLimits = basis.year === 2026 ? { income: '100만원', salary: '500만원' } : { income: '300만원', salary: '750만원' }
  const submittedBasis = getPayrollBasis((submittedInput?.basisId ?? basis.id) as PayrollBasisId)
  const submittedFigures = getPolicyFigures(submittedBasis)

  return (
    <main className="flex-1 max-w-3xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold mb-2">급여 세금 간편 계산</h1>
      <p className="text-gray-500 mb-6">{basis.label} · 월급여 기준 공제세금 빠른 확인<span className="block text-sm">{figures.longTermCareBasisLabel}</span></p>
      <PayrollBasisExpiredNotice />

      <div className="mt-6 space-y-6">
        <InputCard title="월급여 정보 입력">
          <PayrollBasisPicker basis={basis} isAuto={isAuto} outdated={outdated} onChoose={setChosen} />

          <div>
            <label htmlFor="monthlyGross" className="label">월 세전 급여 <span className="text-red-400">*</span></label>
            <div className="relative">
              <input id="monthlyGross"
                type="text" inputMode="numeric"
                placeholder="예: 3,500,000"
                value={monthlyGross}
                onChange={(e) => setMonthlyGross(formatNum(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleCalc()}
                className="input-field pr-8"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm pointer-events-none">원</span>
            </div>
            <p className="hint">월 세전 급여를 입력하세요 (최소 10만원)</p>
          </div>

          <div>
            <label htmlFor="nonTaxable" className="label">월 비과세 금액 <span className="text-xs font-normal text-slate-500">(없으면 0 입력)</span></label>
            <div className="relative">
              <input id="nonTaxable"
                type="text" inputMode="numeric"
                placeholder="예: 200,000"
                value={nonTaxable}
                aria-invalid={Boolean(nonTaxableValidation.error)}
                aria-describedby="non-taxable-feedback"
                onChange={(e) => setNonTaxable(formatNum(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && handleCalc()}
                className="input-field pr-12"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm pointer-events-none">원/월</span>
            </div>
            <p className="hint">식대 등 비과세 항목 (4대보험·소득세 계산에서 제외)</p>
            <NonTaxableNotice validation={nonTaxableValidation} />
          </div>

          <div>
            <label className="label">공제대상가족 수 (본인 포함)</label>
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n} type="button"
                  onClick={() => {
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
          </div>

          <div>
            <label className="label">공제대상가족 중 8세 이상 20세 이하 자녀 수</label>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: Math.max(1, Number(dependents) || 1) }, (_, i) => i).map((n) => (
                <button key={n} type="button" onClick={() => setChildren(String(n))}
                  className={`px-4 py-2.5 rounded-xl text-sm font-semibold border ${children === String(n) ? 'bg-brand-700 border-brand-600 text-white' : 'bg-white border-slate-200 text-slate-600'}`} aria-pressed={children === String(n)}>
                  {n}명
                </button>
              ))}
            </div>
            <p className="hint">배우자·부모 등은 가족 수에만 포함하고, 여기에는 해당 연령의 자녀만 입력하세요</p>
          </div>

          <fieldset aria-describedby="withholding-help">
            <legend className="label">소득세 원천징수 비율</legend>
            <div className="flex gap-2">
              {WITHHOLDING_PERCENTAGES.map((percentage) => (
                <button key={percentage} type="button"
                  aria-pressed={withholdingPercentage === percentage}
                  onClick={() => setWithholdingPercentage(percentage)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border ${withholdingPercentage === percentage ? 'bg-brand-700 border-brand-600 text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
                  {percentage}%
                </button>
              ))}
            </div>
            <p id="withholding-help" className="hint">매달 미리 내는 소득세의 비율입니다. 연말정산으로 확정되는 최종 세금 자체를 줄이는 선택은 아닙니다. 실제 변경은 회사에 신청해야 합니다.</p>
          </fieldset>

          <button
            type="button" onClick={handleCalc} disabled={!isValid}
            className="btn-primary w-full py-3.5 text-base"
          >
            세금 계산하기
          </button>
        </InputCard>

        <CalculationNotice isStale={isStale} basisChanged={submittedInput !== null && submittedInput.basisId !== basis.id} />

        {result?.healthLimitUnconfirmed && <HealthLimitHold year={submittedBasis.year} />}

        {result && !result.healthLimitUnconfirmed && (
          <div className="space-y-4 animate-slide-up">
            <ResultHighlight
              label="월 실수령액"
              value={formatKRW(result.monthlyNet)}
              subtitle={`월 세전 ${formatKRW(parseNum(submittedInput?.monthlyGross ?? ''))} → 공제 ${formatKRW(result.totalDeduction)}`}
            />

            <BreakdownCard
              title="월 공제 내역"
              items={[
                { label: `국민연금 (${submittedFigures.pensionRateLabel})`, value: formatKRW(result.nationalPension) },
                { label: `건강보험 (${submittedFigures.healthRateLabel})`, value: formatKRW(result.healthInsurance) },
                { label: '장기요양 (건보료 기준)', value: formatKRW(result.longTermCare) },
                { label: `고용보험 (${submittedFigures.employmentRateLabel})`, value: formatKRW(result.employment) },
                { label: `소득세 (원천징수 ${submittedInput?.withholdingPercentage}%)`, value: formatKRW(result.incomeTax) },
                { label: '지방소득세 (소득세×10%)', value: formatKRW(result.localTax) },
                { label: '월 총 공제', value: `-${formatKRW(result.totalDeduction)}`, highlight: true, color: 'text-red-600' },
              ]}
            />

            <AppliedBasisNotice label={`${submittedBasis.label} · ${submittedFigures.longTermCareBasisLabel}`} asOf={submittedBasis.asOf}
              monthlyTaxable={parseNum(submittedInput?.monthlyGross ?? '') - parseNum(submittedInput?.nonTaxable ?? '')} />

            <Disclaimer year={submittedBasis.year} />
          </div>
        )}

        <RelatedCalculators items={RELATED} />

        {/* ── 가이드 콘텐츠 ─────────────────────────────────── */}
        <GuideSection
          title="월급에서 빠지는 세금, 어떻게 정해질까?"
          intro={
            <p>
              직장인 월급에서 공제되는 항목은 크게 <strong>4대보험</strong>과
              <strong> 소득세·지방소득세</strong> 두 묶음으로 나뉩니다.
              회사는 매월 근로소득 간이세액표에 따라 소득세를 원천징수합니다.
              이 계산기도 월 과세급여와 공제대상 가족 수에 맞는 표의 금액을 조회하며,
              월 과세급여가 1,000만원을 넘으면 같은 표의 초과 구간 산식을 적용합니다.
              미리 낸 소득세는 연말정산에서 정산합니다.
            </p>
          }
          sections={[
            {
              heading: '원천징수와 연말정산의 관계',
              body: (
                <>
                  <p>
                    매월 떼는 소득세는 정확한 1년치 세금을 미리 알 수 없기 때문에
                    국세청이 정한 <strong>간이세액표</strong>를 기반으로 한 추정치입니다.
                    이를 “원천징수”라고 부르며, 그 해 12월까지의 모든 소득과 공제 항목을
                    합산해 다음 해 1~2월에 다시 계산하는 것이 “연말정산”입니다.
                  </p>
                  <p>
                    매월 떼인 세금이 실제 세금보다 많았다면 환급(13월의 월급)을 받고,
                    적었다면 추가 납부해야 합니다. 매월 공제액은 부양가족 수·간이세액
                    선택(80%·100%·120% 중) 등에 따라 달라집니다. 본 계산기는 선택한 비율을
                    적용한 월 예상액입니다.
                  </p>
                </>
              ),
            },
            {
              heading: '비과세 항목 활용법',
              body: (
                <>
                  <p>
                    회사에서 식사나 그 밖의 음식물을 제공받지 않는 근로자의 식사대는
                    월 20만원까지 비과세 대상입니다. 급여명세서에서 비과세로 처리된 금액을 확인하세요.
                  </p>
                  <p>
                    같은 월급이라도 비과세 금액이 달라지면 원천징수세액과 보험료가 달라질 수 있습니다.
                    월 공제액 차이를 12배 한 값은 연말정산 후 실제 절세액과 다를 수 있습니다.
                  </p>
                </>
              ),
            },
            {
              heading: '부양가족 공제',
              body: (
                <p>
                  본인을 포함한 공제대상 가족 수에 따라 국세청 근로소득 간이세액표의
                  원천징수 세액이 달라집니다. 본인을 포함해
                  배우자, 직계존비속(부모·자녀), 형제자매 중 일정 요건을 충족하는
                  사람이 대상입니다. 배우자와 부양가족의 소득 요건은 연간 소득금액 합계 {familyLimits.income} 이하입니다.
                  근로소득만 있으면 총급여 {familyLimits.salary} 이하까지 포함합니다.
                  가족 관계별 나이와 생계 요건도 함께 확인하세요.
                </p>
              ),
            },
            {
              heading: '월 공제액과 연 실수령 차이',
              body: (
                <p>
                  본 계산기는 월별 평균 공제액을 보여주지만, 실제로는 매월 공제액이
                  조금씩 다를 수 있습니다. 회사가 적용하는 원천징수 비율이 여기서 선택한
                  비율과 다른 경우, 분기별 보너스가 있는 경우, 연말정산 결과를 매년 2월
                  급여에 반영하는 경우 등 다양한 변동 요인이 있습니다. 연 단위로 봤을
                  때의 실수령률은 입력한 급여와 공제 조건에 따라 달라집니다.
                </p>
              ),
            },
          ]}
          formula={{
            title: '월 공제 계산 흐름',
            description:
              '본 계산기는 월 세전 급여에서 비과세를 차감한 “월 과세급여”를 기준으로 각 보험료와 세금을 계산합니다.',
            items: [
              { label: '① 월 과세급여', value: '월 세전 급여 - 월 비과세 금액' },
              { label: '② 4대보험', value: '월 과세급여 × 각 보험 요율 (국민연금·건강보험 상·하한 반영)' },
              { label: '③ 소득세', value: '국세청 근로소득 간이세액표 조견표(월급여·부양가족수 기준)를 그대로 조회, 자녀세액공제 차감 후 선택 비율 적용·10원 미만 절사 (월급여 1천만원 초과 시 별표2 고소득 산식 적용)' },
              { label: '④ 지방소득세', value: '소득세 × 10% (계산기에서는 10원 미만 버림)' },
              { label: '⑤ 월 실수령액', value: '월 세전 - (4대보험 + 소득세 + 지방소득세)' },
            ],
          }}
          referenceTable={{
            caption: '월급별 공제 합계 참고표',
            footnote:
              `${basis.year}년 요율 기준, 부양가족 1명·비과세 없음·원천징수 100% 가정. 실수령액은 회사 정책에 따라 다를 수 있습니다.`,
            headers: ['4대보험', '소득세+지방세', '월 실수령'],
            rows: referenceRows,
          }}
          legalBasis={[
            { label: '소득세법 (근로소득공제, 세액공제 등)' },
            { label: '국민연금법, 국민건강보험법, 고용보험법' },
            { label: '지방세법 제103조 (지방소득세)' },
            {
              label: '국세청 홈택스 (간이세액표 조회)',
              href: 'https://www.hometax.go.kr',
            },
            {
              label: '국세청 연말정산 안내',
              href: 'https://www.nts.go.kr',
            },
          ]}
          disclaimer={
            <>
              본 계산기는 {basis.year}년 기준 근로소득 간이세액표에 선택한 비율을 적용한 예상값입니다. 회사가
              적용하는 간이세액표 비율(80%·100%·120%), 추가 공제 신고(주택자금·기부금
              등), 회사 규정에 따라 실제 공제액과 차이가 발생할 수 있습니다. 정확한
              세액은 국세청 홈택스의 간이세액표 조회 또는 회사 인사담당부서에 문의하세요.
            </>
          }
        />

        <FaqAccordion
          items={[
            {
              q: '왜 매월 공제액이 조금씩 달라지나요?',
              a: '회사가 적용하는 간이세액표 비율, 분기별 보너스 지급, 연말정산 환급·추가납부 분할 반영, 비과세 항목 적용 시점 변동 등 여러 이유로 매월 공제액이 달라질 수 있습니다. 입력한 급여가 매월 같다고 가정한 예상액이므로 실제 급여명세서와 비교해 보세요.',
            },
            {
              q: '간이세액표 80%·100%·120% 중 어느 게 좋나요?',
              a: '이 계산기에서 각 비율의 예상액을 비교할 수 있습니다. 80%는 매달 미리 내는 소득세가 적고, 120%는 많습니다. 최종 세금은 연말정산에서 확정되므로 비율 선택만으로 절세하거나 환급을 보장받는 것은 아닙니다. 실제 변경은 회사에 소득세 원천징수세액 조정신청서 등을 제출해야 하며, 제출일 이후 지급분부터 해당 과세기간 종료일까지 변경 비율을 적용합니다. 별도 신청이 없으면 100%입니다.',
            },
            {
              q: '비과세 식대 20만원은 어디서 적용되나요?',
              a: '회사에서 식사나 그 밖의 음식물을 제공받지 않는 경우 월 20만원 한도에서 비과세로 처리한 식사대를 월 비과세 금액에 포함하세요. 월 세전 급여에 이미 포함된 식사대를 다시 더하지 마세요.',
            },
            {
              q: '부양가족은 어떤 사람이 대상인가요?',
              a: `본인과 기본공제 요건을 충족하는 가족을 셉니다. 배우자는 나이 제한이 없고, 일반적으로 직계존속은 60세 이상, 직계비속은 20세 이하, 형제자매는 20세 이하 또는 60세 이상입니다. 배우자와 부양가족은 연간 소득금액 합계가 ${withParticle(familyLimits.income, "을/를")} 초과하면 제외합니다. 근로소득만 있으면 총급여 ${familyLimits.salary} 이하까지 포함합니다. 생계 요건과 장애인 나이 요건 예외도 확인하세요.`,
            },
            {
              q: '연말정산 환급금은 언제 받나요?',
              a: '대부분 회사가 매년 2월 또는 3월 급여에 환급금을 함께 지급합니다. 회사마다 다를 수 있으니 인사담당부서에 확인하세요. 만약 연말정산 결과 추가 납부해야 한다면 같은 시기에 차감되며, 금액이 큰 경우 분할 납부가 가능합니다.',
            },
            {
              q: '4대보험과 소득세 중 어느 게 더 많이 떼나요?',
              a: `연봉 5,000만원 미만 구간에서는 4대보험 부담이 소득세보다 큽니다. 4대보험은 월급의 ${figures.employeeInsuranceShareLabel}로 정률 부과되는 반면, 소득세는 누진세율이 적용되어 연봉 4,000만원 미만은 실효세율 3% 내외에 불과합니다. 연봉이 7,000만원을 넘으면 소득세 부담이 4대보험을 추월하기 시작하며, 1억원 이상에서는 소득세가 훨씬 큽니다.`,
            },
            {
              q: '실수령액을 늘리는 방법이 있나요?',
              a: `① 비과세 항목 최대 활용(식대 월 20만원·차량유지비 월 20만원·6세 이하 자녀 보육수당 자녀 1인당 월 20만원), ② 부양가족 등록 확인(소득 없는 부모·자녀), ③ 연금계좌 세액공제(연금저축 연 600만원, 퇴직연금 합산 연 900만원 한도, 총급여 5,500만원 이하 15%·초과 12%, 지방소득세 포함 16.5%·13.2% — 공제 효과는 소득·납입액과 다른 공제·감면에 따라 달라지며, 환급액은 이미 낸 세금(기납부세액)에서 공제·감면 후 최종 세금(결정세액)을 뺀 차액으로 정해집니다), ④ 의료비·교육비·기부금 영수증 챙기기, ⑤ 요건을 갖춘 무주택자의 월세액 세액공제(총급여 8,000만원 이하, 월세액 연 ${basis.year === 2026 ? '1,000만원' : '1,400만원'} 한도, 15~17%)·주택임차차입금 원리금 상환액 공제 등이 효과적입니다.`,
            },
            {
              q: '회사가 임의로 공제 항목을 늘려도 되나요?',
              a: '아니요. 회사는 법정 항목(4대보험·소득세·지방소득세) 외에는 근로자의 동의 없이 임의로 임금을 공제할 수 없습니다(근기법 제43조). 회사 부담분 보험료를 근로자에게 떠넘기거나, 회사 잘못으로 인한 손해를 임의 공제하는 것은 위법입니다. 부당 공제는 고용노동부에 진정할 수 있습니다.',
            },
          ]}
        />
      </div>
    </main>
  )
}
