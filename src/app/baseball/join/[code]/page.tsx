import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { JoinTeamClient } from './join-team-client';
import Link from 'next/link';
import { IconX, IconWarning, IconArrowRight } from '@/components/icons';
import { PaperCard } from '@/components/baseball/living-annual';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = {
  title: 'Join Team | Helm Baseball',
  description: 'Join a baseball team',
};

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function JoinTeamPage({ params }: PageProps) {
  const { code } = await params;
  const supabase = await createClient();

  // Check if user is authenticated
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    // Redirect to signup with return URL
    redirect(`/baseball/signup?returnTo=/baseball/join/${code}`);
  }

  // Get player record
  const { data: player } = await supabase
    .from('baseball_players')
    .select('id, first_name, last_name, player_type')
    .eq('user_id', user.id)
    .single();

  if (!player) {
    redirect('/baseball/signup');
  }

  // Find team by invite code - try both methods.
  // 1. First check baseball_team_invitations.code.
  //
  // Same pre-membership problem as the join_code branch below, and the same
  // shape of fix. Whoever lands on this page is by definition not yet on the
  // team, and this table's SELECT policy is staff-scoped (a coach reading
  // their OWN team's invitations) — so no row-level predicate can admit this
  // reader. RLS never sees the `code` a query filters on, so "prove you
  // already hold the code" is only expressible as a function argument compared
  // server-side. The resolver returns identity columns only and never the code
  // itself.
  //
  // It deliberately does NOT filter on is_active/expires_at, so the
  // inactive/expired cards below can tell the player the truth instead of
  // showing "invalid code" for a real invitation that was simply switched off.
  type ResolvedInvitation = {
    invitation_id: string;
    team_id: string;
    expires_at: string | null;
    is_active: boolean | null;
    team_name: string;
    team_type: string;
    organization_name: string | null;
    organization_city: string | null;
    organization_state: string | null;
    organization_logo_url: string | null;
  };

  const { data: resolvedInvitations, error: invitationRpcError } = (await supabase.rpc(
    'resolve_baseball_team_invitation_by_code' as never,
    { p_code: code } as never,
  )) as { data: ResolvedInvitation[] | null; error: { message?: string } | null };

  if (invitationRpcError) {
    // Do not collapse an infrastructure failure into "invalid code" silently —
    // that reads to the player as a bad link and to us as nothing at all.
    console.error(
      '[join] invitation code resolver failed (is migration 20260729000100 applied?):',
      invitationRpcError.message ?? invitationRpcError,
    );
  }

  // Set-returning function: an unmatched code comes back as an empty array.
  const invitation = resolvedInvitations?.[0] ?? null;

  // 2. If not found, check direct join_code on baseball_teams
  type TeamWithInviteCode = {
    id: string;
    name: string;
    team_type: string;
    organizations: {
      name: string;
      location_city: string | null;
      location_state: string | null;
      logo_url: string | null;
    } | null;
  };

  let team: TeamWithInviteCode | null = null;
  let isInvitationBased = false;
  let isExpired = false;
  let isInactive = false;

  if (invitation) {
    // The resolver returns a flat row rather than the embedded organizations
    // join the old query used, so the branding block is rebuilt here. An
    // invitation whose team has no organization still resolves — the card just
    // renders without program branding.
    team = {
      id: invitation.team_id,
      name: invitation.team_name,
      team_type: invitation.team_type,
      organizations: invitation.organization_name
        ? {
            name: invitation.organization_name,
            location_city: invitation.organization_city,
            location_state: invitation.organization_state,
            logo_url: invitation.organization_logo_url,
          }
        : null,
    };
    isInvitationBased = true;
    isInactive = !invitation.is_active;
    isExpired = invitation.expires_at ? new Date(invitation.expires_at) < new Date() : false;
  } else {
    // Try direct team invite code. Whoever lands on this page is by definition
    // not yet on the team, so no row-level predicate on baseball_teams can let
    // them read it — RLS never sees the `join_code` value a query filters on,
    // only which rows the viewer already belongs to. The code is passed as an
    // argument to a SECURITY DEFINER resolver instead, which compares it
    // server-side and hands back identity columns only (never the code itself).
    type ResolvedTeam = {
      id: string;
      name: string;
      team_type: string;
      organization_id: string | null;
    };

    const { data: resolvedTeams } = (await supabase.rpc(
      'resolve_baseball_team_by_join_code' as never,
      { p_join_code: code } as never,
    )) as { data: ResolvedTeam[] | null; error: unknown };

    // Set-returning function: an unmatched code comes back as an empty array,
    // which leaves `team` null and falls through to the invalid-code card.
    const directTeam = resolvedTeams?.[0] ?? null;

    if (directTeam) {
      // The resolver returns organization_id rather than the embedded
      // organizations join the old query used, so the branding block is read
      // in a second hop. organizations carries its own SELECT policy, which
      // the tenant-isolation migrations leave alone, so a prospective joiner
      // can still resolve the program name/city/logo shown on the card.
      const { data: organization } = directTeam.organization_id
        ? await supabase
            .from('organizations')
            .select('name, location_city, location_state, logo_url')
            .eq('id', directTeam.organization_id)
            .maybeSingle()
        : { data: null };

      team = {
        id: directTeam.id,
        name: directTeam.name,
        team_type: directTeam.team_type,
        organizations: organization,
      };
    }
  }

  // Check if player is already a member of this team
  if (team) {
    const { data: existingMembership } = await supabase
      .from('baseball_team_members')
      .select('id')
      .eq('player_id', player.id)
      .eq('team_id', team.id)
      .single();

    if (existingMembership) {
      return (
        <div className="min-h-dvh bg-auth-baseball flex items-center justify-center p-4 sm:p-6">
          <PaperCard className="max-w-md w-full rounded-2xl p-6 sm:p-8 text-center">
            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="text-xl font-semibold text-warm-900 mb-2">Already a Member</h1>
            <p className="text-warm-600 mb-6">
              You&apos;re already a member of <span className="font-medium">{team.name}</span>.
            </p>
            <Link
              href="/baseball/player/today"
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 active:bg-primary-800 transition-colors"
            >
              Go to Player Today
              <IconArrowRight size={18} />
            </Link>
          </PaperCard>
        </div>
      );
    }
  }

  // Invalid code - team not found
  if (!team) {
    return (
      <div className="min-h-dvh bg-auth-baseball flex items-center justify-center p-4 sm:p-6">
        <PaperCard className="max-w-md w-full rounded-2xl p-6 sm:p-8 text-center">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border"
            style={{
              backgroundColor: 'color-mix(in oklch, var(--notice-error-ink) 16%, transparent)',
              borderColor: 'color-mix(in oklch, var(--notice-error-ink) 32%, transparent)',
            }}
          >
            <IconX size={32} className="text-[color:var(--notice-error-ink)]" />
          </div>
          <h1 className="text-xl font-semibold text-warm-900 mb-2">Invalid Invite Code</h1>
          <p className="text-warm-600 mb-6">
            This team invitation code is invalid or has expired.
          </p>
          <Link
            href="/baseball/dashboard"
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 active:bg-primary-800 transition-colors"
          >
            Go to Dashboard
            <IconArrowRight size={18} />
          </Link>
        </PaperCard>
      </div>
    );
  }

  // Check if invitation is active and not expired (only for invitation-based joins)
  if (isInvitationBased && (isInactive || isExpired)) {
    return (
      <div className="min-h-dvh bg-auth-baseball flex items-center justify-center p-4 sm:p-6">
        <PaperCard className="max-w-md w-full rounded-2xl p-6 sm:p-8 text-center">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ backgroundColor: 'color-mix(in oklch, var(--pursuit-ink) 8%, transparent)' }}
          >
            <IconWarning size={32} className="text-pursuit" />
          </div>
          <h1 className="text-xl font-semibold text-warm-900 mb-2">
            Invitation {isExpired ? 'Expired' : 'Inactive'}
          </h1>
          <p className="text-warm-600 mb-6">
            This team invitation is no longer {isExpired ? 'valid' : 'active'}. Please contact your coach for a new invite link.
          </p>
          <Link
            href="/baseball/dashboard"
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 active:bg-primary-800 transition-colors"
          >
            Go to Dashboard
            <IconArrowRight size={18} />
          </Link>
        </PaperCard>
      </div>
    );
  }

  const organization = team.organizations;

  return (
    <JoinTeamClient
      inviteCode={code}
      playerId={player.id}
      playerName={`${player.first_name} ${player.last_name}`}
      playerType={player.player_type || 'high_school'}
      isInvitationBased={isInvitationBased}
      team={{
        id: team.id,
        name: team.name,
        teamType: team.team_type || 'high_school',
        season: null,
        organization: organization ? {
          name: organization.name,
          city: organization.location_city,
          state: organization.location_state,
          logoUrl: organization.logo_url,
        } : undefined,
      }}
    />
  );
}
