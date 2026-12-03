import * as React from 'react';
import { Button, ChevronRightIcon, FeatureCard, GitCompareIcon, UsersIcon } from 'helmv3';

// The week's action on the green card is the ivory key with forest ink: the Tournaments page draws it this way
// (a primary key on the green would read as a dark ghost). A second key is the shared on-green ghost.
const goKey = `
.ds-feat-go.ch-btn {
  background: var(--ch-on-green-plate);
  color: var(--ch-green-800);
  text-shadow: none;
  box-shadow: var(--ch-on-dark-primary-shadow);
}
`;

export const UpNext = () => (
  <div style={{ maxWidth: 440 }}>
    <style>{goKey}</style>
    <FeatureCard
      kicker="Oct 14 – 15 · Oak Hollow CC"
      chip="Tomorrow"
      soon
      label="Up next: Demo University Invitational"
      title="Demo University Invitational"
      line="36 holes · Stroke play · Best 4 of 5 count each round."
      foot={
        <>
          <Button size="sm" leftIcon={UsersIcon} className="ds-feat-go">
            Pick the lineup
          </Button>
          <Button size="sm" variant="ghost" leftIcon={GitCompareIcon} className="ch-btn--on-green">
            Compare lineup options
          </Button>
        </>
      }
    />
  </div>
);

export const Later = () => (
  <div style={{ maxWidth: 440 }}>
    <FeatureCard
      kicker="Oct 28 · Pinehurst No. 2"
      chip="In 3 weeks"
      title="Fall qualifier, round 1"
      line="18 holes · Stroke play · Top 5 make the travel team."
    />
  </div>
);

export const WholeCardLink = () => (
  <div style={{ maxWidth: 440 }}>
    <FeatureCard
      href="/tournaments/fall-qualifier"
      kicker="Oct 28 · Pinehurst No. 2"
      chip="In 3 days"
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          Fall qualifier, round 1
          <ChevronRightIcon size={18} aria-hidden="true" />
        </span>
      }
      line="First tee 8:10 · You’re in the second group with Dylan Brooks."
      foot="Then: Conference championship · Nov 9 – 11 · Oak Hollow CC"
    />
  </div>
);

export const LiveNow = () => (
  <div style={{ maxWidth: 440 }}>
    <FeatureCard
      onClick={() => {}}
      kicker="Round 2 of 2 · Oak Hollow CC"
      chip="Live now"
      soon
      title="Demo University Invitational"
      line="Maya Okafor leads the team at 2 under through 11. The team is 3rd of 12."
    />
  </div>
);

export const TeamCode = () => (
  <div style={{ maxWidth: 320 }}>
    <FeatureCard kicker="Team code" label="Team code" title="HX4-22Q" line="Players join with this code. You approve each one." />
  </div>
);
