import type { Metadata } from 'next'
import { AboutView } from '@/components/landing/AboutView'

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'About',
  description:
    'Helm Sports Labs was created by two former collegiate athletes who were tired of spreadsheets and group chats — and built one premium platform for running a college program.',
  openGraph: {
    title: 'About — Helm Sports Labs',
    description:
      'Helm Sports Labs was created by two former collegiate athletes who were tired of spreadsheets and group chats — and built one premium platform for running a college program.',
    type: 'website',
    url: '/about',
  },
}

export default function AboutPage() {
  return <AboutView />
}
