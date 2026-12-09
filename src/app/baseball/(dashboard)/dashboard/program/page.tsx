// SECURITY: this route was a whole-file 'use client' page with NO server-side
// auth check at all — only a client-side `user?.role !== 'coach'` render
// branch (harmless UX message, kept in ProgramClient unchanged). Coach-only
// per nav-registry.ts ("Organization / program-level details"). Thin server
// wrapper matches the repo's standard shape.
import { requireBaseballCoachRoute } from '@/lib/baseball/server-route-guards';
import ProgramClient from './ProgramClient';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function ProgramPage() {
  await requireBaseballCoachRoute();
  return <ProgramClient />;
}
