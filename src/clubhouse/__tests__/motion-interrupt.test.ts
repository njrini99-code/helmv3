import { describe, expect, it } from 'vitest';
import { judgeInterrupt, type InterruptRow } from '../../../e2e/clubhouse-gate/interrupt';

/**
 * B3 (motion audit 2026-12-03): the interruption probe's judge, calibrated on the audit's own traces
 * (`~/helm-audit-runs/2026-12-03-motion-audit/frames1-frames-{W,C4x}.json`, vertical offset in px per frame while a
 * person reverses the motion). The sheet's reversal is clean in both tiers. The bell's is not: as the close starts, the
 * drop pops 7 to 8 px further open for one frame and then turns, in WebKit and in Chromium at 4x CPU alike.
 */
const W_BELL: InterruptRow[] = [[46,-140],[53,-140],[61,-140],[69,-136.3],[81,-128.49],[91,-121.49],[101,-113.94],[110,-105.73],[121,-96.72],[131,-86.79],[139,-78.19],[151,-64.66],[161,-53.91],[171,-44.78],[181,-37.55],[191,-31.9],[199,-28.25],[211,-23.82],[221,-20.85],[222,-20.58],[232,-17.9],[247,-15.1],[255,-6.97],[261,-14.45],[271,-28.34],[281,-44.64],[291,-64.04],[301,-84.63],[311,-100.57],[321,-110.78],[331,-117.52],[340,-121.87],[352,-126.14],[361,-128.58],[369,-130.35],[380,-132.5],[391,-133.94],[399,-134.9],[409,-135.92],[421,-136.92],[431,-137.66],[440,-138.16],[449,-138.53],[461,-139],[471,-139.3],[481,-139.54],[489,-139.71],[501,-139.87],[511,-139.95],[521,-139.99],[531,-140]];
const W_SHEET: InterruptRow[] = [[82,626.52],[102,626.52],[107,612.77],[117,584.01],[127,553.32],[139,513.39],[146,484.5],[156,449.41],[167,402.18],[177,354.85],[185,314.68],[197,255.09],[218,204.18],[236,282.92],[237,287.71],[247,334.69],[257,396.08],[267,459.7],[277,507.39],[287,537.86],[297,558.12],[307,572.52],[317,583.29],[327,591.64],[337,598.26],[347,603.62],[357,608.01],[367,611.63],[377,614.63],[387,617.13],[397,619.39],[407,620.93],[417,622.59],[427,623.6],[437,624.5],[447,625.21],[457,625.79],[467,626.13],[477,626.39],[487,626.5]];
const C_BELL: InterruptRow[] = [[72,-140],[105,-140],[122,-140],[138,-130.5],[155,-118.77],[171,-105.47],[188,-89.77],[205,-71.79],[221,-53.61],[238,-39.53],[255,-30.13],[272,-23.69],[288,-19.06],[305,-15.52],[322,-12.76],[338,-10.55],[355,-8.73],[372,-1.59],[388,-22.54],[405,-49.38],[421,-83.28],[438,-107.23],[455,-118.96],[471,-125.62],[488,-129.94],[505,-132.92],[521,-135.04],[538,-136.62],[555,-137.76],[571,-138.59],[588,-139.19],[605,-139.6],[621,-139.85],[638,-139.97],[655,-140]];
const C_SHEET: InterruptRow[] = [[68,626.52],[268,626.52],[284,626.52],[301,578.88],[368,313.06],[384,232.33],[401,171.74],[418,131.56],[434,131.56],[501,506.08],[518,549.56],[534,574.2],[551,589.88],[568,600.73],[584,608.45],[601,614.15],[618,618.29],[634,621.34],[651,623.51],[668,624.99],[684,625.93],[701,626.41]];

describe('judgeInterrupt', () => {
  it('the sheet reversed by Escape turns from where it is (W and C 4x), long frames included', () => {
    expect(judgeInterrupt(W_SHEET, 'sheet')).toEqual([]);
    expect(judgeInterrupt(C_SHEET, 'sheet')).toEqual([]);
  });

  it('flags the bell: it pops further open for a frame as the close starts (W and C 4x)', () => {
    expect(judgeInterrupt(W_BELL, 'bell')).toEqual(['bell: pops 8 px ahead at 255 ms, then turns']);
    expect(judgeInterrupt(C_BELL, 'bell')).toEqual(['bell: pops 7 px ahead at 372 ms, then turns']);
  });

  it('the same bell without the pop is clean: a turn from near rest may restart at the curve speed', () => {
    const fixed = W_BELL.filter(([at]) => at !== 255);
    expect(judgeInterrupt(fixed, 'bell')).toEqual([]);
  });

  it('a teleport fails: the reversal starting from the far end', () => {
    const teleport: InterruptRow[] = [...W_SHEET.slice(0, 13), [228, 610], [238, 618], [248, 622], [258, 625], [268, 626.5]];
    expect(judgeInterrupt(teleport, 'sheet')).toEqual(['sheet: jumps 406 px in one frame at 228 ms']);
  });

  it('a one-frame flash somewhere else fails too', () => {
    const flash: InterruptRow[] = [...W_SHEET.slice(0, 13), [228, 600], ...W_SHEET.slice(14)];
    expect(judgeInterrupt(flash, 'sheet')).toEqual(['sheet: pops 396 px ahead at 228 ms, then turns']);
  });

  it('a smooth turn with the speed carried through is clean', () => {
    const smooth: InterruptRow[] = Array.from({ length: 60 }, (_, i) => [i * 8, -60 * Math.sin((i / 59) * Math.PI)]);
    expect(judgeInterrupt(smooth, 'plate')).toEqual([]);
  });

  it('ignores frames where the element is absent, and frames under 4 ms apart', () => {
    expect(judgeInterrupt([[0, null], [8, 0], [9, 40], [16, 4], [24, 8], [32, 12]], 'x')).toEqual([]);
  });
});
