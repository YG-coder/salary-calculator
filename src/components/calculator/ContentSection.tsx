import { withParticle } from "@/lib/korean";
/**
 * src/components/calculator/ContentSection.tsx
 * 역할: 계산기 하단 SEO 콘텐츠 섹션 (Server Component)
 * - 애드센스 승인용 고품질 텍스트 (1,200자+)
 * - 연봉 구간별 실수령 참고 테이블 (SEO 롱테일 키워드 흡수)
 * - 소득세 세율 구간 시각화 카드
 * - 내부 링크: /about, / (체류시간 + 크롤링 구조 강화)
 *
 * BUG FIX: 테이블 "월 세전" 칸에 실제 계산값 monthlyGross 필드 추가
 *   이전: annual.replace() 로 "2,400", "1원" 같은 깨진 값 출력
 *   수정: 데이터 객체에 monthlyGross 직접 포함
 */
import Link from 'next/link'
import { getPolicyFigures } from '@/lib/policyFigures'
import type { PayrollBasis } from '@/lib/policyYear'
import { calculateSalary, formatKRW } from '@/lib/salary'
import { calculateEmployeeEmploymentInsurance } from '@/lib/insurancePremiums'

/**
 * 연봉 구간별 참고 실수령액 테이블
 * 조건: 부양가족 1명(본인), 비과세 0, 일반 근로자 기준 근사값
 * monthlyGross: 연봉 ÷ 12 (만원 단위)
 */
const buildReferenceTable = (asOf: Date) => [24, 30, 36, 40, 48, 50, 60, 70, 80, 100, 120].map((million) => {
  const annualSalary = million * 1_000_000
  const result = calculateSalary({ annualSalary, nonTaxable: 0, dependents: 1 }, asOf)
  return {
    annual: formatKRW(annualSalary),
    monthlyGross: `${Math.round(result.monthlyGross / 10_000).toLocaleString()}만원`,
    monthlyNet: `약 ${Math.round(result.monthlyNet / 10_000).toLocaleString()}만원`,
    rate: `${((result.monthlyNet / result.monthlyGross) * 100).toFixed(1)}%`,
  }
})

export default function ContentSection({ basis }: { basis: PayrollBasis }) {
  const figures = getPolicyFigures(basis)
  const { pensionMinMan, pensionMaxMan, healthLimits } = figures
  return (
    <section className="mt-10 space-y-6" aria-label="연봉 계산 안내">

      {/* ── 본문 설명 카드 ───────────────────────────────────── */}
      <div className="card p-6 sm:p-8 space-y-7">

        <div>
          <h2 className="text-base font-bold text-slate-800 mb-2">
            연봉 실수령액이란?
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            연봉 실수령액이란 세전 연봉에서 4대보험(국민연금, 건강보험, 장기요양보험, 고용보험)과
            소득세·지방소득세를 공제한 후 실제로 통장에 입금되는 금액입니다. 동일한 연봉이라도
            비과세 항목, 부양가족 수, 회사 규모(두루누리 사회보험 지원 여부)에 따라 실수령액이
            크게 달라질 수 있습니다. 실수령 비율은 연봉과 공제 조건에 따라 달라지며,
            연봉이 높아지면 누진세율 적용으로 소득세 부담이 늘며 총 공제율도 달라집니다.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-800 mb-3">
            4대보험 계산 방법 ({figures.year}년 기준)
          </h2>
          <ul className="text-sm text-slate-600 leading-relaxed space-y-3 list-none pl-0">
            {[
              {
                name: '국민연금',
                desc: `월 과세 급여에서 천원 미만을 버린 기준소득월액의 ${withParticle(figures.pensionRateLabel, '을/를')} 근로자가 부담합니다. 기준소득월액 상한은 ${pensionMaxMan}만원, 하한은 ${pensionMinMan}만원으로 이 범위 내에서만 계산됩니다. 월 급여가 ${pensionMaxMan}만원을 초과해도 ${pensionMaxMan}만원 기준으로 계산되어 최대 ${withParticle(formatKRW(figures.pensionMaxEmployee), "이/가")} 공제됩니다.`,
              },
              {
                name: '건강보험',
                desc: `월 과세 급여(보수월액)의 ${withParticle(figures.healthRateLabel, '을/를')} 근로자가 부담합니다. 회사도 동일 금액을 부담하며, 이 계산기는 근로자 부담분만 표시합니다. ${healthLimits.confirmed
                  ? `직장가입자 보수월액보험료는 ${figures.year}년 1월분부터 근로자·회사 합산 월 ${formatKRW(healthLimits.totalMin)} ~ ${formatKRW(healthLimits.totalMax)} 범위에서 부과되므로(보건복지부 고시), 근로자 부담분은 월 ${formatKRW(healthLimits.employeeMin)} ~ ${formatKRW(healthLimits.employeeMax)} 안에서 계산됩니다.`
                  : `직장가입자 보수월액보험료에는 해마다 보건복지부가 고시하는 월 상·하한이 있습니다. ${figures.year}년 상·하한은 아직 고시되지 않아, 상·하한에 따라 결과가 달라질 수 있는 급여는 계산을 보류합니다.`} 연봉 5,000만원 기준 월 약 14만원 수준입니다.`,
              },
              {
                name: '장기요양보험',
                desc: `건강보험료에 ${withParticle(figures.longTermCareRateLabel, '을/를')} 곱합니다. (${figures.longTermCareRatioLabel})를 소수점 다섯째 자리에서 반올림한 비율이며, ${figures.longTermCareBasisLabel}입니다.${figures.year === 2026 ? ' 2026년 1~10월분은 반올림하기 전 비율을 써서 10원 차이가 날 수 있습니다.' : ''} 노인 장기요양 서비스 재원 마련을 위해 건강보험료와 함께 납부하며, 건강보험료가 결정되면 자동으로 산출됩니다.`,
              },
              {
                name: '고용보험',
                desc: `월 과세 급여의 ${withParticle(figures.employmentRateLabel, '을/를')} 근로자가 부담합니다. 실직 시 실업급여, 육아휴직급여, 직업훈련비 지원 등에 활용됩니다. 월 급여 400만원 기준 약 ${calculateEmployeeEmploymentInsurance(4_000_000, basis.asOf).toLocaleString()}원 수준입니다.${figures.employmentPending ? ' 근로자 부담을 1.0%로 올리는 시행령 개정안은 아직 확정되지 않았습니다.' : ''}`,
              },
            ].map(({ name, desc }) => (
              <li key={name} className="flex gap-2.5">
                <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-brand-400 mt-[7px]" />
                <span>
                  <strong className="font-semibold text-slate-700">{name}: </strong>
                  {desc}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-800 mb-2">
            소득세 계산 방법 — 누진세율 구조
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            소득세는 누진세율 구조로, 과세표준이 높을수록 더 높은 세율이 적용됩니다.
            연 과세 급여에서 근로소득공제(소득 구간별 공제율 적용, 최대 2,000만원)와
            인적공제(부양가족 1인당 150만원)를 차감한 과세표준에 아래 세율을 적용합니다.
            다만 매월 원천징수되는 소득세는 이 누진세율표를 직접 적용하지 않고, 국세청이
            월급여·부양가족 수별로 고시하는 근로소득 간이세액표 조견표를 그대로 조회해
            결정되며, 실제 확정 세액은 다음 해 연말정산을 통해 정산됩니다.
          </p>
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { range: '1,400만원 이하', rate: '6%' },
              { range: '5,000만원 이하', rate: '15%' },
              { range: '8,800만원 이하', rate: '24%' },
              { range: '1.5억원 이하',   rate: '35%' },
              { range: '3억원 이하',     rate: '38%' },
              { range: '5억원 이하',     rate: '40%' },
              { range: '10억원 이하',    rate: '42%' },
              { range: '10억원 초과',    rate: '45%' },
            ].map(({ range, rate }) => (
              <div key={range} className="bg-slate-50 rounded-lg px-3 py-2 text-center">
                <p className="text-xs text-slate-500">{range}</p>
                <p className="text-sm font-bold text-brand-700">{rate}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            * 지방소득세는 소득세의 10%가 추가 부과됩니다.
            근로소득세액공제(총급여 3,300만원 이하 74만원, 소득이 높을수록 최소 20만원까지
            단계적으로 축소) 적용 후 실납부액이 결정됩니다.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-800 mb-2">
            비과세 항목이란? — 절세의 시작
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            비과세 급여는 소득세·4대보험 산정에서 제외되는 항목으로, 잘 활용할수록 실수령액이
            늘어납니다. 대표적 비과세 항목으로는 월 20만원 한도 식대 보조금, 차량 유지비(월 20만원
            한도), 6세 이하 자녀의 보육수당(2026년 1월부터 자녀 1인당 월 20만원 한도, 기획재정부
            「2026년부터 이렇게 달라집니다」), 생산직 근로자 초과근무수당, 국외근로소득(월 100만원
            한도) 등이 있습니다. 각 항목은 소득세법이 정한 요건(지급 대상·용도·증빙)을 갖춰야 비과세로
            인정됩니다. 연봉 협상 시 비과세 항목을 최대한 활용하면 실수령액을 유지하면서 세금 부담을
            줄일 수 있습니다.
          </p>
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-800 mb-2">
            실수령액을 높이는 절세 방법
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            연말정산과 비과세 항목을 적극 활용하면 세후 소득을 높일 수 있습니다.
            첫째, 연금계좌 세액공제는 연금저축 연 600만원, 개인형 퇴직연금(IRP) 등 퇴직연금을
            합산하면 연 900만원까지가 세액공제 대상 납입한도입니다(국세청 원천세 안내). 공제율은
            총급여 5,500만원(종합소득금액 4,500만원) 이하 15%, 초과 12%이며, 지방소득세를 포함하면
            16.5%·13.2%입니다. 900만원을 모두 납입하고 16.5%가 적용되는 조건이면 공제액은
            148.5만원이지만, 이는 조건에 따른 세액공제 효과이지 확정 환급액이 아닙니다. 연금계좌의
            실제 세액공제 효과는 소득·납입액과 다른 공제·감면 적용에 따라 달라지고, 연말정산 환급액은
            이미 낸 세금(기납부세액)에서 공제·감면 후 최종 세금(결정세액)을 뺀 차액으로 정해집니다
            (국세청 연말정산 안내). 둘째, 의료비·교육비·기부금·신용카드 사용액은 연말정산 시 공제 항목으로
            반영됩니다. 셋째, 월세액 세액공제는 총급여 8,000만원(종합소득금액 7,000만원) 이하의
            무주택 세대주·세대원이 국민주택규모(85㎡) 또는 기준시가 4억원 이하 주택을 임차하고
            전입신고로 임대차계약서와 주민등록 주소가 같을 때, 월세액 연 {figures.year === 2026 ? '1,000만원' : '1,400만원'} 한도로 총급여
            5,500만원 이하 17%, 초과~8,000만원 이하 15%를 공제합니다({figures.year === 2026
              ? '국세청 연말정산 안내'
              : '조세특례제한법 제95조의2, 2027년 귀속. 대통령령으로 정하는 청년은 17%'}).
          </p>
        </div>

        {/* 주의사항 + 내부링크 */}
        <div className="bg-brand-50 rounded-xl p-4 border border-brand-100">
          <p className="text-xs text-brand-700 leading-relaxed">
            <strong className="font-semibold">📌 주의사항:</strong>{' '}
            본 계산기는 {figures.year}년 기준 근사값을 제공하며, 실제 급여는 회사 규정·
            두루누리 사회보험 지원·특수 공제 항목 등에 따라 달라질 수 있습니다.
            정확한 세금 신고 및 급여 계산은 반드시 담당 세무사 또는{' '}
            <a
              href="https://www.hometax.go.kr"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-brand-900"
            >
              국세청 홈택스
            </a>
            를 통해 확인하세요.{' '}
            <Link href="/about" className="underline hover:text-brand-900">
              서비스 소개
            </Link>
            에서 이 계산기에 대해 더 알아볼 수 있습니다.
          </p>
        </div>
      </div>

      {/* ── 연봉 구간별 실수령 참고 테이블 ──────────────────── */}
      <div className="card p-6 sm:p-8">
        <h2 className="text-base font-bold text-slate-800 mb-1">
          연봉별 월 실수령액 참고표 ({figures.year}년 기준)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          부양가족 1명(본인), 비과세 없음, 일반 근로자 기준 근사값입니다.
          정확한 금액은 위 계산기에 직접 입력해 확인하세요.
        </p>

        <div className="overflow-x-auto -mx-2" tabIndex={0}>
          <table className="w-full text-sm border-collapse min-w-[400px]">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-3 py-2.5 text-left   text-xs font-semibold text-slate-600 rounded-tl-lg">연봉</th>
                <th className="px-3 py-2.5 text-right  text-xs font-semibold text-slate-600">월 세전</th>
                <th className="px-3 py-2.5 text-right  text-xs font-semibold text-slate-600">월 실수령 (참고)</th>
                <th className="px-3 py-2.5 text-right  text-xs font-semibold text-slate-600 rounded-tr-lg">실수령률</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {buildReferenceTable(basis.asOf).map(({ annual, monthlyGross, monthlyNet, rate }, i) => (
                <tr key={annual} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                  <td className="px-3 py-2.5 font-semibold text-slate-800">{annual}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{monthlyGross}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-brand-700">{monthlyNet}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{rate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500 mt-3">
          * 위 표는 참고용 근사값입니다.{' '}
          <Link href="/" className="text-brand-700 underline font-medium">
            계산기
          </Link>
          에 정확한 연봉을 입력하면 실제 공제 내역을 항목별로 확인할 수 있습니다.
        </p>
      </div>

    </section>
  )
}
