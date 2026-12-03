import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tourFixture } from '../../../preview/fixtures-tournaments';
import { FieldSheet } from '../round-actions';
import type { ChTourEvent } from '../types';
import '../../../__tests__/dialog-polyfill';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
const saveField = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/tournaments', () => ({ saveTournamentField: saveField, substituteTournamentPlayer: vi.fn(), markTournament: vi.fn() }));
vi.mock('../../../ui/Toast', async (orig) => ({ ...(await orig<typeof import('../../../ui/Toast')>()), useToast: () => vi.fn(), useDelayedToast: () => () => () => {} }));

beforeEach(() => saveField.mockReset());
afterEach(cleanup);

/**
 * Codex review of PR #2720: a saved place is the host's (`final_place`), which beats the standings. The field sheet fills
 * its place inputs only with places the coach entered; a calculated place is the empty input's placeholder, so saving a
 * score correction never pins today's arithmetic as the host's place.
 */
const done = tourFixture('ready').home.events.find((e) => e.status === 'complete' && (e.field?.teams.length ?? 0) > 2)!;

function withField(): { event: ChTourEvent; hosted: string; calculated: string } {
  const field = done.field!;
  const others = field.teams.filter((t) => !t.us);
  const hosted = others[0]!;
  const calculated = others[1]!;
  const teams = field.teams.map((t) =>
    t.id === hosted.id ? { ...t, place: 'T4', placeN: 4, hostPlace: { n: 4, tied: true } } : t.us ? { ...t, place: 'T2', placeN: 2, hostPlace: null } : { ...t, hostPlace: null },
  );
  return { event: { ...done, field: { ...field, teams } }, hosted: hosted.name, calculated: calculated.name };
}

describe('the field sheet · places', () => {
  it('shows a calculated place as a placeholder and saves only the places the coach entered', async () => {
    saveField.mockResolvedValueOnce({ success: true });
    const { event, hosted, calculated } = withField();
    render(<FieldSheet open onClose={vi.fn()} event={event} />);
    const dialog = await screen.findByRole('dialog');
    const rowOf = (name: string) => within(dialog).getByDisplayValue(name).closest('fieldset')!;
    const placeOf = (row: HTMLElement) => within(row).getByLabelText(/^Place/) as HTMLInputElement;

    const us = dialog.querySelector('fieldset')!;
    expect(placeOf(us).value).toBe('');
    expect(placeOf(us).placeholder).toBe('2');
    expect((within(us).getByLabelText('Tied') as HTMLInputElement).checked).toBe(false);

    const calc = event.field!.teams.find((t) => t.name === calculated)!;
    expect(placeOf(rowOf(calculated)).value).toBe('');
    expect(placeOf(rowOf(calculated)).placeholder).toBe(String(calc.placeN));

    expect(placeOf(rowOf(hosted)).value).toBe('4');
    expect((within(rowOf(hosted)).getByLabelText('Tied') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save the field' }));
    await waitFor(() => expect(saveField).toHaveBeenCalledTimes(1));
    const [, sent] = saveField.mock.calls[0]!;
    expect(sent.us).toEqual({ place: null, tied: false });
    for (const t of sent.teams as Array<{ name: string; place: number | null; tied: boolean }>) {
      if (t.name === hosted) expect(t).toMatchObject({ place: 4, tied: true });
      else expect(t.place).toBeNull();
    }
  });
});
