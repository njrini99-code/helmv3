import * as React from 'react';
import { Button, CopyIcon, CrhStateBlock, GraduationCapIcon, PlusIcon, RotateCwIcon, Surface, UploadIcon, UserPlusIcon, UsersIcon } from 'helmv3';

// The block's rules live under [data-ch-crh='on'], which the roster and classes screens set on their <main>.
const Lane = ({ children }: { children: React.ReactNode }) => (
  <div data-ch-crh="on" style={{ maxWidth: 480 }}>
    {children}
  </div>
);

export const EmptyWithActions = () => (
  <Lane>
    <Surface variant="card" level={2} padded={false} title="Players">
      <CrhStateBlock icon={UsersIcon} title="No players yet" body="Share your team code or invite by email. Players show here once you approve them.">
        <Button variant="primary" leftIcon={UserPlusIcon}>
          Invite players
        </Button>
        <Button leftIcon={CopyIcon}>Copy team code</Button>
      </CrhStateBlock>
    </Surface>
  </Lane>
);

export const Failed = () => (
  <Lane>
    <Surface variant="card" level={2} padded={false} title="Players">
      <CrhStateBlock kind="failed" title="The roster didn’t load" body="Nothing you saved is lost. Try again.">
        <Button leftIcon={RotateCwIcon}>Try again</Button>
      </CrhStateBlock>
    </Surface>
  </Lane>
);

export const EmptyNoActions = () => (
  <Lane>
    <Surface variant="card" level={2} padded={false} title="Teammates">
      <CrhStateBlock icon={UsersIcon} title="No teammates yet" body="Your coach adds players to the team. They’ll show here." />
    </Surface>
  </Lane>
);

export const ClassesEmpty = () => (
  <Lane>
    <Surface variant="card" level={2} padded={false} title="Your classes">
      <CrhStateBlock
        icon={GraduationCapIcon}
        title="No classes yet"
        body="Add your schedule so practice and travel are planned around it. Your coach sees when you’re in class. Your teammates don’t."
      >
        <Button variant="primary" leftIcon={UploadIcon}>
          Import schedule
        </Button>
        <Button leftIcon={PlusIcon}>Add a class</Button>
      </CrhStateBlock>
    </Surface>
  </Lane>
);
