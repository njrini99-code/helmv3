import type { Metadata } from 'next'
import { PricingView } from '@/components/landing/PricingView'

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Helm Sports Labs is built for all levels and all budgets. Set up a quick call to see how Helm fits your program.',
  openGraph: {
    title: 'Pricing — Helm Sports Labs',
    description:
      'Helm Sports Labs is built for all levels and all budgets. Set up a quick call to see how Helm fits your program.',
    type: 'website',
    url: '/pricing',
  },
}

export default function PricingPage() {
  return <PricingView />
}
