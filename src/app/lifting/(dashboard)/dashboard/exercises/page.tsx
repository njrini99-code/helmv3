// =============================================================================
// src/app/lifting/(dashboard)/dashboard/exercises/page.tsx
//
// Helm Lifting Lab — exercise library (server component).
// Fetches exercises for the resolved org and passes them to
// ExerciseLibraryClient which owns the create / edit / archive flow.
// =============================================================================

import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { fromUntyped } from '@/lib/supabase/untyped';
import { resolveLiftingAccess, resolveLiftingOrgIdForUser } from '@/lib/lifting/access';
import { ExerciseLibraryClient } from '@/components/lifting/exercises/ExerciseLibraryClient';
import type { HelmLiftingExerciseRow } from '@/lib/types/helm-lifting-data';
import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Exercises' };


async function getExercises(orgId: string): Promise<HelmLiftingExerciseRow[]> {
  const supabase = await createClient();
  const { data } = await fromUntyped(supabase, 'helm_lifting_exercises')
    .select('*')
    .eq('organization_id', orgId)
    .order('name', { ascending: true })
    .limit(500) as { data: HelmLiftingExerciseRow[] | null };
  return data ?? [];
}

export default async function ExercisesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/lifting/login');

  const orgId = await resolveLiftingOrgIdForUser();
  if (!orgId) redirect('/lifting/coach');

  const access = await resolveLiftingAccess(orgId);
  if (!access.canView) redirect('/lifting/login');

  const exercises = await getExercises(orgId);

  return (
    <ExerciseLibraryClient
      exercises={exercises}
      orgId={orgId}
      canEdit={access.canEdit}
    />
  );
}
