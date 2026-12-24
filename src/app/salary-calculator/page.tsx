import { withPageMetadata } from "@/lib/metadata";
/**
 * src/app/salary-calculator/page.tsx
 * 실수령액 계산기 페이지
 */

import type { Metadata } from 'next'
import { Suspense } from 'react'
import Script from 'next/script'
import CalculatorForm from '@/components/calculator/CalculatorForm'
import ContentSection from '@/components/calculator/ContentSection'
import FaqSection from '@/components/calculator/FaqSection'
import RelatedCalculators from '@/components/calculator/RelatedCalculators'
import SalaryAmountLinks from '@/components/calculator/SalaryAmountLinks'
import { SITE_URL, SITE_NAME } from '@/lib/constants'
import { BasisLabelText, LongTermCareBasisText, ByPayrollBasis, PayrollBasisExpiredNotice } from '@/components/policy/PolicyPhase'
import { getServerPolicyYear, getServerPayrollBasis, renderByBasis } from '@/lib/serverPolicy'
import { buildWebAppJsonLd, buildFaqJsonLd } from '@/lib/jsonld'

const PATH = '/salary-calculator'

/** 제목·설명의 연도가 새해에 바뀌도록 한 시간마다 다시 만든다. 화면 본문은 브라우저에서 바로 바뀐다. */
export const revalidate = 3600

export function generateMetadata(): Metadata {
  const year = getServerPolicyYear()
  return withPageMetadata({
    title: `연봉 실수령액 계산기 ${year} | ${SITE_NAME}`,
    description: `${year}년 기준 연봉 실수령액을 빠르게 계산하세요. 4대보험(국민연금·건강보험·고용보험) 및 소득세·지방소득세 자동 반영.`,
    // ⚠️ 홈의 연봉별 표에서 ?salary=...&nonTaxable=... 형태로 들어오므로 쿼리가 붙은
    //    URL이 별도 페이지로 색인되지 않도록 기본 주소를 canonical로 고정한다.
    //    SITE_URL은 metadataBase를 통해 프로젝트 표준인 퓨니코드로 출력된다.
    alternates: { canonical: `${SITE_URL}${PATH}` },
  }, "/salary-calculator")
}

const RELATED = [
  {
    href: '/salary-comparison-calculator',
    emoji: '📊',
    label: '연봉 비교 계산기',
    description: '두 연봉의 실수령액 차이 비교',
  },
  {
    href: '/target-salary-calculator',
    emoji: '🎯',
    label: '목표 실수령액 역산 계산기',
    description: '원하는 실수령액 → 필요 연봉',
  },
  {
    href: '/social-insurance-calculator',
    emoji: '🏥',
    label: '4대보험 계산기',
    description: '4대보험 항목별 상세 계산',
  },
  {
    href: '/severance-pay-calculator',
    emoji: '📦',
    label: '퇴직금 계산기',
    description: '근속기간별 퇴직금 산출',
  },
  {
    href: '/payroll-tax-calculator',
    emoji: '🧾',
    label: '급여 세금 간편 계산',
    description: '월급 세금 빠른 확인',
  },
  {
    href: '/unemployment-benefit-calculator',
    emoji: '🛡️',
    label: '실업급여 계산기',
    description: '퇴직 후 받을 실업급여 예상',
  },
]

export default function Page() {
  const basis = getServerPayrollBasis()
  const webAppJsonLd = buildWebAppJsonLd(basis)
  const faqJsonLd = buildFaqJsonLd(basis)

  return (
    <>
      <Script
        id="webapp-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppJsonLd) }}
      />
      <Script
        id="faq-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <main className="flex-1 max-w-3xl mx-auto px-4 py-10">
        <h1 className="text-3xl font-bold mb-4">연봉 실수령액 계산기</h1>

        <p className="text-gray-500 mb-6">
          <BasisLabelText /> · 4대보험 + 소득세 자동 계산
          <span className="block text-sm"><LongTermCareBasisText /></span>
        </p>
        <PayrollBasisExpiredNotice />

        <div className="mt-6">
          <Suspense fallback={<div className="card p-6 text-sm text-slate-500">계산기를 불러오는 중…</div>}>
            <CalculatorForm />
          </Suspense>
        </div>

        <div className="mt-10">
          <ByPayrollBasis nodes={renderByBasis((item) => <ContentSection basis={item} />)} />
        </div>

        <div className="mt-10">
          <FaqSection />
        </div>

        <RelatedCalculators items={RELATED} title="함께 사용하면 좋은 계산기" />

        {/* 세금계산기 외부 CTA */}
        <section className="mt-10 rounded-2xl border bg-blue-50 p-6">
          <h2 className="text-base font-bold mb-1 text-slate-900">
            세금 상세 계산이 필요하신가요?
          </h2>
          <p className="text-slate-600 text-sm mb-4">
            부가세, 종합소득세 등 더 자세한 세금 계산은 세금계산기에서 확인하세요.
          </p>
          <a
            href="https://taxsim.kr"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            세금 계산기 바로가기 →
          </a>
        </section>

        <div className="mt-12">
          <SalaryAmountLinks />
        </div>

      </main>
    </>
  )
}
