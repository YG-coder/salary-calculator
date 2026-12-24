import type { ReactNode } from 'react'
import { buildMetadata, PAGE_META } from '@/lib/metadata'
/** 첫 화면의 적용 연도가 새해 뒤에도 맞도록 한 시간마다 다시 만든다. */
export const revalidate = 3600
export const metadata = buildMetadata(PAGE_META.unemploymentBenefitCalculator)
export default function Layout({ children }: { children: ReactNode }) { return children }
