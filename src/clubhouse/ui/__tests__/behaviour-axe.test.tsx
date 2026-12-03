import axe from 'axe-core';
import { act, cleanup, render } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { useEffect, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Article XVII (component behaviour audit, 3 Dec 2026): axe-core over each shared control in each of its states, in jsdom.
 * `color-contrast` is off (jsdom paints nothing) and so is `region` (a control on its own sits in no landmark). Real timers:
 * axe schedules its own work. Matrix row X1.
 */

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn(), hapticScrub: vi.fn() }));
vi.mock('../../lib/use-phone', () => ({ useChPhone: () => true }));
vi.mock('../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true, updatePreferences: vi.fn() }) }));

import '../../__tests__/dialog-polyfill';
import { Button, IconButton } from '../Button';
import { Checkbox } from '../Checkbox';
import { ChoiceGroup } from '../ChoiceGroup';
import { ConfirmAction } from '../ConfirmAction';
import { ActionSheet, FormSheet, ListSheet } from '../FormSheet';
import { Menu } from '../Menu';
import { Modal } from '../Modal';
import { Segmented } from '../Segmented';
import { Select } from '../Select';
import { Slider } from '../Slider';
import { Stepper } from '../Stepper';
import { Switch } from '../Switch';
import { ToastProvider, useToast } from '../Toast';

afterEach(cleanup);

async function violations(ui: ReactNode, after?: () => void) {
  const { container } = render(
    <LazyMotion features={domAnimation}>
      <main className="ch-root" data-ui="clubhouse">
        {ui}
      </main>
    </LazyMotion>,
  );
  if (after) act(after);
  const res = await axe.run(container.ownerDocument.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

function Toasts() {
  const toast = useToast();
  useEffect(() => {
    toast({ title: 'Saved', action: { label: 'Undo', run: () => {} } });
    toast({ title: 'Couldn’t save', tone: 'error' });
  }, [toast]);
  return null;
}

const OPTIONS = [
  { value: 'week' as const, label: 'Week' },
  { value: 'day' as const, label: 'Day' },
];

describe('axe-core on every state of the shared controls (X1)', () => {
  it.each<[string, () => ReactNode, (() => void)?]>([
    ['Button idle, busy, disabled, done', () => (
      <>
        <Button onClick={() => {}}>Save</Button>
        <Button busy onClick={() => {}}>Saving</Button>
        <Button disabled onClick={() => {}}>Send</Button>
        <Button done onClick={() => {}}>Save</Button>
        <IconButton icon={Pencil} label="Rename" onClick={() => {}} />
      </>
    )],
    ['Modal open', () => <Modal open onClose={() => {}} title="Term dates"><p>Body</p></Modal>],
    ['Modal busy', () => <Modal open busy onClose={() => {}} title="Term dates"><p>Body</p></Modal>],
    ['ConfirmAction busy', () => <ConfirmAction open busy onClose={() => {}} title="Delete this round?" confirm="Delete round" onConfirm={() => {}} />],
    ['FormSheet busy', () => <FormSheet open busy onClose={() => {}} title="Edit player" onAction={() => {}}><p>Fields</p></FormSheet>],
    ['ListSheet', () => <ListSheet open onClose={() => {}} title="Alerts"><p>Rows</p></ListSheet>],
    ['ActionSheet', () => <ActionSheet open onClose={() => {}} title="Delete this round?" actions={[{ label: 'Delete round', onClick: () => {} }]} />],
    ['Menu open', () => <Menu label="Round" items={[{ label: 'Open', onSelect: () => {} }, { label: 'Share', disabled: true, onSelect: () => {} }]} trigger={(t) => <button type="button" {...t}>Round actions</button>} />, () => document.querySelector<HTMLButtonElement>('button')?.click()],
    ['Segmented as radios', () => <Segmented label="Sort" value="week" options={OPTIONS} onChange={() => {}} />],
    ['Segmented as tabs', () => (
      <>
        <Segmented label="View" value="week" options={OPTIONS} onChange={() => {}} panel={(v: string) => `p-${v}`} />
        <div id="p-week" role="tabpanel" aria-label="Week">Grid</div>
      </>
    )],
    ['ChoiceGroup', () => <ChoiceGroup legend="Who can see it" value="team" onChange={() => {}} options={[{ value: 'team', label: 'The team' }, { value: 'coaches', label: 'Coaches', disabled: true }]} />],
    ['Checkbox on, off, mixed', () => (
      <>
        <Checkbox checked onChange={() => {}}>On</Checkbox>
        <Checkbox checked={false} onChange={() => {}}>Off</Checkbox>
        <Checkbox checked={false} indeterminate onChange={() => {}}>Some</Checkbox>
      </>
    )],
    ['Switch on and busy', () => (
      <>
        <Switch checked onChange={() => {}} label="Alerts" />
        <Switch checked busy onChange={() => {}} label="Reminders" />
      </>
    )],
    ['Slider, Stepper and Select', () => (
      <>
        <Slider label="Intensity" value={3} min={1} max={5} step={1} onChange={() => {}} />
        <Stepper label="Minutes" value={0} min={0} max={10} onChange={() => {}} />
        <Select label="Timezone" value="a" onChange={() => {}} options={[{ value: 'a', label: 'Eastern' }]} />
      </>
    )],
    ['Toasts, done and error', () => <ToastProvider><Toasts /></ToastProvider>],
  ])('%s', async (_name, ui, after) => {
    expect(await violations(ui(), after)).toEqual([]);
  });
});
