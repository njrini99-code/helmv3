'use client';

import { usePathname } from 'next/navigation';
import { HomeSkeleton } from '../screens/home/HomeSkeleton';

/**
 * What a cold entry draws inside the shell's silhouette (`/golf/loading.tsx`, above the dashboard layout). Home gets its
 * own skeleton. Every other route gets the empty page frame: a generic title bar and rows were the shape of no page, so
 * the route's own page or loading boundary jumped over them when it landed. Route skeletons are not imported here: each
 * carries its page's stylesheet, and this module sits in the root loading boundary's CSS (see AliasSkeleton).
 */
export function BootSkeleton() {
  if (usePathname() === '/golf/dashboard') return <HomeSkeleton />;
  return <main className="ch-boot-page" aria-busy="true" aria-label="Loading" />;
}
