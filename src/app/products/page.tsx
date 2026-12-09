import type { Metadata } from 'next';
import { MarketingShell } from '@/components/landing/MarketingShell';
import { MarketingScrollProvider } from '@/lib/motion/gsap/MarketingScrollProvider';
import { ProductsLanding } from '@/components/products/landing/ProductsLanding';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Products',
  description:
    'The Helm platform for college programs: GolfHelm and BaseballHelm — track every shot, calculate 87 stats a round, and let CoachHelm find the root.',
};

export default function ProductsPage() {
  return (
    <>
      {/* Replaces the standalone <SmoothScroll>: Lenis now runs on GSAP's
          ticker and feeds ScrollTrigger, so the pinned dock and the scrubbed
          CoachHelm cascade read the same interpolated scroll position the page
          is actually painting. Two independent loops would judder. */}
      <MarketingScrollProvider anchors />
      {/* MarketingShell carries the same header/footer/Request-Demo modal as
          /, /about and /pricing — the products body keeps its own dark
          FinalCta band, so the shell's extra CTA band stays off. */}
      <MarketingShell>
        <ProductsLanding />
      </MarketingShell>
    </>
  );
}
