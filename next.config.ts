// next.config.ts
import type { NextConfig } from 'next'
import { PHASE_PRODUCTION_BUILD } from 'next/constants'
import { assertMinimumWageComparisonPolicy } from './src/lib/policy/minimumWageComparison'
import { assertUnemploymentPolicyYear } from './src/lib/policy/unemployment'
import { assertRetirementTaxPolicyYear } from './src/lib/policy/retirementTax'
import { listPendingPolicies } from './src/lib/policyFigures'
import { POLICY_YEARS, assertPolicyFresh, getPayrollBasis } from './src/lib/policyYear'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    assertPolicyFresh()
    assertMinimumWageComparisonPolicy()
    for (const year of POLICY_YEARS) {
      assertUnemploymentPolicyYear(year)
      assertRetirementTaxPolicyYear(year)
    }
    // 확정 전 항목은 화면에 안내하므로 빌드를 막지 않되, 배포할 때마다 로그로 알린다.
    for (const item of listPendingPolicies(getPayrollBasis('2027H1'))) console.warn(`[정책 확인 필요] 2027년 ${item} — docs/2027-policy-registration.md`)
  }
  return nextConfig
}
