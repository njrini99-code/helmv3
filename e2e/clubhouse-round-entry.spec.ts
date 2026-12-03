import { test, expect, type Page } from '@playwright/test';

/**
 * BEFORE EVIDENCE ONLY (temporary branch, never merged): main as of f97bd8769, with the setup preview given fake live ports
 * and ?state=loading mapped to the old RoundEntrySkeleton.
 *
 * New round (P011), the round entry fixes of 2026-12-03, in a real browser. Runs in the UI check's projects (ui-phone:
 * WebKit on the iPhone 17 Pro preset, 402 wide; ui-desktop: Chromium at 1440) and leaves its screenshots and numbers in
 * the run's output.
 *
 *   PMAC-03: the loading page draws the page itself. Each card and the dock stand where the loaded page puts them.
 *   PMAC-05: "Show this round live to" keeps its three choices inside the card at 402 and 375 (the narrowest current
 *            iPhone), at the default Text Size and at XXL, the largest step Clubhouse follows (lib/type-scale.ts).
 *
 * PMAC-04 (no write when the page opens) is a unit test: setup/__tests__/LiveShareField.test.tsx.
 */
test.skip(process.env.CH_QUALITY !== '1', 'Use CH_QUALITY=1 with playwright.clubhouse.config.ts.');

/** iOS XXL body (23px) over the default (17px), as TypeScaleScript stamps it. */
const XXL = String(Math.round((23 / 17) * 1000) / 1000);

async function open(page: Page, path: string, scale?: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: 'load' }).catch(() => page.goto(path, { waitUntil: 'load' }));
  expect(response?.status(), `${path} did not render`).toBe(200);
  await page.addStyleTag({
    content:
      'nextjs-portal { display: none !important; } *, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; transition-delay: 0s !important; caret-color: transparent !important; }' +
      (scale ? ` html { --ch-type-scale: ${scale} !important; }` : ''),
  });
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('main').first()).toBeVisible(); // before: the old skeleton is main.ch-rd
  await page.locator('.ch-root[data-hydrated]').first().waitFor({ state: 'attached', timeout: 30_000 }).catch(() => {});
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** The live-share row as drawn: where the well sits against its field, and each choice's words against its key. */
function liveRow(page: Page) {
  return page.evaluate(() => {
    const field = document.querySelector('.ch-lv-share');
    const well = field?.querySelector<HTMLElement>('.ch-seg');
    if (!field || !well) return null;
    const f = field.getBoundingClientRect();
    const w = well.getBoundingClientRect();
    const options = [...well.querySelectorAll('.ch-seg__b')].map((b) => {
      const r = b.getBoundingClientRect();
      const l = (b.querySelector('.ch-seg__l') ?? b).getBoundingClientRect();
      return { label: b.textContent ?? '', key: Math.round(r.width * 10) / 10, words: Math.round(l.width * 10) / 10, cut: l.left < r.left - 0.5 || l.right > r.right + 0.5 };
    });
    return {
      field: Math.round(f.width * 10) / 10,
      well: Math.round(w.width * 10) / 10,
      spare: Math.round((f.right - w.right) * 10) / 10,
      overflow: w.left < f.left - 0.5 || w.right > f.right + 0.5 || well.scrollWidth > well.clientWidth + 1,
      options,
    };
  });
}

/** The boxes that must not move when the page lands, top and height to the half pixel. */
function boxes(page: Page) {
  return page.evaluate(() => {
    const at = (sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round((r.top + scrollY) * 2) / 2, height: Math.round(r.height * 2) / 2 };
    };
    return {
      band: at('.ch-rsu-band'),
      course: at('.ch-rsu-course'),
      details: at('.ch-rsu-card[aria-label="Round details"]'),
      live: at('.ch-lv-share'),
      scorecard: at('.ch-rsu-hc'),
      note: at('.ch-rsu-note'),
      dockHeight: at('.ch-rsu-dock')?.height ?? null,
    };
  });
}

test('round entry: the loading page stands where the page lands (PMAC-03) @ui-check', async ({ page }, testInfo) => {
  const project = testInfo.project.name;
  // No qualifier open, so the loaded page is the one the loading page draws (an open qualifier adds its card under the course).
  await open(page, '/clubhouse-preview/setup?state=noqualifiers');
  await page.locator('.ch-lv-share [role="radiogroup"]').waitFor();
  const loaded = await boxes(page);
  const loadedShot = testInfo.outputPath(`round-entry-loaded-${project}.png`);
  await page.screenshot({ path: loadedShot, fullPage: true, animations: 'disabled' });
  await testInfo.attach(`round-entry-loaded-${project}.png`, { path: loadedShot, contentType: 'image/png' });

  await open(page, '/clubhouse-preview/setup?state=loading');
  const loading = await boxes(page);
  const loadingShot = testInfo.outputPath(`round-entry-loading-${project}.png`);
  await page.screenshot({ path: loadingShot, fullPage: true, animations: 'disabled' });
  await testInfo.attach(`round-entry-loading-${project}.png`, { path: loadingShot, contentType: 'image/png' });

  await testInfo.attach(`round-entry-boxes-${project}.json`, { body: JSON.stringify({ loaded, loading }, null, 2), contentType: 'application/json' });
  for (const key of Object.keys(loaded) as Array<keyof typeof loaded>) {
    expect.soft(loading[key], `${key} on ${project}`).toEqual(loaded[key]);
  }
});

test('round entry: the live-share choices stay inside the card at 402 and 375, default Text Size and XXL (PMAC-05) @ui-check', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'ui-phone', 'A phone measurement.');
  const rows: Array<Record<string, unknown>> = [];
  for (const width of [402, 375]) {
    await page.setViewportSize({ width, height: width === 402 ? 874 : 812 });
    for (const scale of [undefined, XXL]) {
      // The preview's player defaults to Coaches and team, the longest choice, so it is the chosen (bold) one.
      await open(page, '/clubhouse-preview/setup?state=noqualifiers', scale);
      const group = page.locator('.ch-lv-share [role="radiogroup"]');
      await group.waitFor();
      await group.scrollIntoViewIfNeeded();
      const row = await liveRow(page);
      const name = `round-entry-live-${width}${scale ? '-xxl' : ''}.png`;
      const file = testInfo.outputPath(name);
      await page.locator('.ch-lv-share').screenshot({ path: file, animations: 'disabled' });
      await testInfo.attach(name, { path: file, contentType: 'image/png' });
      rows.push({ width, textSize: scale ? 'XXL' : 'default', ...row });
      expect.soft(row, `the live-share row at ${width}`).not.toBeNull();
      expect.soft(row?.overflow, `the well runs past its field at ${width}, ${scale ? 'XXL' : 'default'} Text Size`).toBe(false);
      for (const o of row?.options ?? []) expect.soft(o.cut, `"${o.label}" is cut at ${width}, ${scale ? 'XXL' : 'default'}`).toBe(false);
    }
  }
  await testInfo.attach('round-entry-live-row.json', { body: JSON.stringify(rows, null, 2), contentType: 'application/json' });
});
