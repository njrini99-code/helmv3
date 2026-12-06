'use client';

import { BrainCircuit, ChartColumn, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import type { ChCoachHome } from '../../data/home';
import { Button } from '../../ui/Button';
import { Modal } from '../../ui/Modal';
import { coachHelmPlayerHref, PlayerPeekCard, type ChPlayerPeek } from '../../ui/PlayerPeek';
import { rebuiltHref } from '../../shell/nav';
import { chTrail } from '../../lib/track';
import { leaderPeek } from './Leaderboard';
import type { ChBriefName, ChBriefPart } from './model';

/**
 * HOME-7 (owner pick B, 3 Dec 2026): the brief under the greeting, with each player it names drawn as a link in the
 * sentence (green, underlined) that opens the player peek, the card a hold shows elsewhere (ui/PlayerPeek: who they
 * are, their last round and average, why they need a look) with Message, Player stats and CoachHelm. The words are the
 * brief's own (HOME-P-02: a count from the rounds, not AI); a page without parts (fixtures) draws `text` as before.
 */
export function Brief({ text, parts, data, className }: { text: string; parts?: ChBriefPart[] | null; data: Pick<ChCoachHome, 'leaderboard' | 'latestRounds'>; className: string }) {
  const [open, setOpen] = useState<ChBriefName | null>(null);
  if (!parts?.length) return <p className={className}>{text}</p>;
  return (
    <>
      <p className={className}>
        {parts.map((p, i) =>
          typeof p === 'string' ? (
            p
          ) : p.playerId ? (
            <button
              data-ctl="CTL-P002-081"
              key={`${p.playerId}-${i}`}
              type="button"
              className="ch-hm-brief__who"
              aria-haspopup="dialog"
              onClick={() => {
                chTrail('home open brief player');
                setOpen(p);
              }}
            >
              {p.label}
            </button>
          ) : (
            p.label
          ),
        )}
      </p>
      <BriefPeek who={open} data={data} onClose={() => setOpen(null)} />
    </>
  );
}

/** The peek's card for a named player: the leaderboard's row when they have one (their figures), else who they are. */
export function briefPeek(who: ChBriefName, data: Pick<ChCoachHome, 'leaderboard' | 'latestRounds'>): ChPlayerPeek {
  const rows = data.leaderboard.error ? null : data.leaderboard.rows;
  const row = rows?.find((r) => r.playerId === who.playerId);
  if (row) return leaderPeek(row, data.latestRounds.error ? [] : data.latestRounds.rounds);
  return { id: who.playerId!, name: who.name };
}

function BriefPeek({ who, data, onClose }: { who: ChBriefName | null; data: Pick<ChCoachHome, 'leaderboard' | 'latestRounds'>; onClose: () => void }) {
  const p = who?.playerId ? briefPeek(who, data) : null;
  const id = p ? encodeURIComponent(p.id) : '';
  const message = p ? rebuiltHref(`/golf/dashboard/messages?player=${id}`) : null;
  const stats = p ? rebuiltHref(`/golf/dashboard/stats?player=${id}`) : null;
  const helm = p ? coachHelmPlayerHref(p.id) : null;
  return (
    <Modal
      open={!!p}
      onClose={onClose}
      detent={0.6}
      title={p?.name ?? ''}
      footer={
        (message || stats) && (
          <>
            {message && (
              <Button data-ctl="CTL-P002-082" leftIcon={MessageSquare} href={message}>
                Message
              </Button>
            )}
            {stats && (
              <Button data-ctl="CTL-P002-083" variant="primary" leftIcon={ChartColumn} href={stats}>
                Player stats
              </Button>
            )}
          </>
        )
      }
    >
      {p && (
        <div className="ch-hm-briefpeek">
          <PlayerPeekCard p={p} />
          {helm && (
            <Button data-ctl="CTL-P002-084" variant="ghost" leftIcon={BrainCircuit} href={helm} className="ch-hm-briefpeek__helm">
              CoachHelm
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
