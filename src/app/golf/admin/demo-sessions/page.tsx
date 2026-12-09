import { connection } from 'next/server';
import Link from 'next/link';
import { getDemoSessions } from '@/app/golf/actions/demo-tracking';
import { IconUsers, IconChevronRight, IconActivity } from '@/components/icons';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = { title: 'Demo sessions' };

// ── helpers ────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

/** Shorten a user-agent string for display without truncating past a natural break */
function shortUA(ua: string | null): string {
  if (!ua) return '—';
  // Grab the first parenthesised segment + product token at the start
  const match = ua.match(/^([A-Za-z/0-9.]+)\s*(\([^)]+\))?/);
  return match ? `${match[1]} ${match[2] ?? ''}`.trim() : ua.slice(0, 60);
}

// ── page ───────────────────────────────────────────────────────────────────

export default async function DemoSessionsPage() {
  // Admin data for this request (its action mints a request id): never prerendered.
  await connection();
  let result: Awaited<ReturnType<typeof getDemoSessions>> | null = null;
  let fetchError: string | null = null;

  try {
    result = await getDemoSessions();
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Failed to load demo sessions.';
  }

  const sessions = result?.sessions ?? [];
  const total = result?.total ?? 0;

  return (
    <div className="min-h-screen bg-cream-100 p-6 md:p-10">
      {/* ── Breadcrumb ─────────────────────────────────────────────────── */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-text-tertiary mb-8">
        <Link href="/admin" className="hover:text-warm-700 transition-colors">
          Helm Bridge
        </Link>
        <IconChevronRight className="w-3.5 h-3.5 text-warm-300" />
        <span className="text-warm-700 font-medium">Demo Sessions</span>
      </nav>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-fw-md bg-primary-50 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
            <IconActivity className="w-5 h-5 text-accent-ink" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-warm-900 tracking-tight">Demo Sessions</h1>
            <p className="text-sm text-text-tertiary mt-0.5">Coaches who explored the shared live demo</p>
          </div>
        </div>

        {/* Summary badge */}
        {result && (
          <div className="flex items-center gap-2 glass-standard rounded-fw-sm px-4 py-2.5 self-start sm:self-auto">
            <IconUsers className="w-4 h-4 text-accent-ink" />
            <span className="text-sm font-semibold text-warm-900">
              {total.toLocaleString()} {total === 1 ? 'entry' : 'entries'}
            </span>
            {total > 200 && (
              <span className="text-xs text-text-tertiary">(showing most recent 200)</span>
            )}
          </div>
        )}
      </div>

      {/* ── Error state ────────────────────────────────────────────────── */}
      {fetchError && (
        <div className="bg-red-50 border border-red-200 rounded-card p-6 text-red-700 text-sm">
          <strong className="font-semibold">Could not load sessions.</strong>
          <p className="mt-1 text-red-600">{fetchError}</p>
        </div>
      )}

      {/* ── Empty state ────────────────────────────────────────────────── */}
      {!fetchError && sessions.length === 0 && (
        <div className="glass-standard rounded-card flex flex-col items-center justify-center py-20 px-6 text-center">
          <div className="w-14 h-14 rounded-fw-md bg-warm-50 flex items-center justify-center mb-4">
            <IconUsers className="w-7 h-7 text-warm-300" />
          </div>
          <p className="text-warm-700 font-medium text-lg">No demo sessions yet</p>
          <p className="text-text-tertiary text-sm mt-2 max-w-xs">
            Sessions appear here once a coach completes the demo gate form and enters the live demo.
          </p>
        </div>
      )}

      {/* ── Table ──────────────────────────────────────────────────────── */}
      {!fetchError && sessions.length > 0 && (
        <div className="glass-standard rounded-card overflow-hidden">
          {/* Scrollable wrapper for narrow viewports */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/30 bg-cream-100">
                  <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wider whitespace-nowrap">
                    Name
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wider whitespace-nowrap">
                    Email
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wider whitespace-nowrap">
                    School / Org
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wider whitespace-nowrap">
                    Entered
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wider whitespace-nowrap">
                    IP
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wider whitespace-nowrap">
                    Browser
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/20">
                {sessions.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-cream-100 transition-colors duration-100 group"
                  >
                    <td className="px-5 py-3.5 text-warm-900 font-medium whitespace-nowrap">
                      {s.name}
                    </td>
                    <td className="px-5 py-3.5 text-warm-700 whitespace-nowrap">
                      <a
                        href={`mailto:${s.email}`}
                        className="hover:text-accent-ink transition-colors underline underline-offset-2 decoration-warm-300 group-hover:decoration-primary-400"
                      >
                        {s.email}
                      </a>
                    </td>
                    <td className="px-5 py-3.5 text-warm-600 whitespace-nowrap">
                      {s.school ?? <span className="text-warm-300">—</span>}
                    </td>
                    <td className="px-5 py-3.5 text-warm-600 whitespace-nowrap tabular-nums">
                      {formatDate(s.entered_at)}
                    </td>
                    <td className="px-5 py-3.5 text-text-tertiary font-mono text-xs whitespace-nowrap">
                      {s.ip ?? <span className="text-warm-300">—</span>}
                    </td>
                    <td className="px-5 py-3.5 text-text-tertiary text-xs max-w-[220px] truncate" title={s.user_agent ?? undefined}>
                      {shortUA(s.user_agent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer note */}
          {total > 200 && (
            <div className="border-t border-white/20 px-5 py-3 text-xs text-text-tertiary text-center">
              Showing the 200 most recent entries of {total.toLocaleString()} total.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
