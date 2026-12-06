import { test, expect } from '@playwright/test';
import path from 'node:path';

/**
 * window.__chAudit.inventory() (scripts/clubhouse/audit/probe.js): the map of what paints. A fixed page with its own
 * `--ch-*` tokens, one element using tokens and one custom value in each category, so the inventory must list every
 * value, count it, and mark which came from a token. Needs no server (setContent), and runs in both engines.
 */
type Category = 'type' | 'color' | 'spacing' | 'radius' | 'border' | 'shadow';

const PAGE = `<!doctype html><html><head><style>
  .ch-root {
    --ch-type-k: 1px;
    --ch-type-15: 400 calc(15 * var(--ch-type-k))/calc(20 * var(--ch-type-k)) sans-serif;
    --ch-type-15-strong: 600 calc(15 * var(--ch-type-k))/calc(20 * var(--ch-type-k)) sans-serif;
    --ch-ink: rgb(20, 30, 40);
    --ch-card: rgb(250, 249, 245);
    --ch-edge: rgb(200, 200, 190);
    --ch-space-2: 8px;
    --ch-space-4: 16px;
    --ch-radius-sm: 8px;
    --ch-radius-lg: 16px;
    --ch-hairline-w: 1px;
    --ch-elevation-1: 0 1px 2px rgba(0, 0, 0, 0.08);
    font: var(--ch-type-15); color: var(--ch-ink); background: var(--ch-card);
  }
  .on { font: var(--ch-type-15-strong); color: var(--ch-ink); background: var(--ch-card); padding: var(--ch-space-4);
        border-radius: var(--ch-radius-lg); border: var(--ch-hairline-w) solid var(--ch-edge); box-shadow: var(--ch-elevation-1); }
  .nested { border-radius: 8px; padding: 8px; }               /* lg 16 less space-2 8: an allowed nested corner */
  .pill { border-radius: 999px; height: 20px; width: 60px; }  /* a capsule */
  .custom-type { font: 500 13px/18px sans-serif; }
  .custom-color { color: rgb(255, 0, 0); }
  .custom-space { padding: 10px; }
  .custom-radius { border-radius: 7px; height: 40px; }
  .custom-border { border: 2px solid var(--ch-edge); }
  .custom-shadow { box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3); height: 20px; }
</style></head><body><main class="ch-root">
  <div class="on">On system<div class="nested">Nested</div><div class="pill"></div></div>
  <p class="custom-type">Custom type</p>
  <p class="custom-color">Custom color</p>
  <div class="custom-space">Custom space</div>
  <div class="custom-radius"></div>
  <div class="custom-border"></div>
  <div class="custom-shadow"></div>
</main></body></html>`;

type Row = { value: string; count: number; token: boolean | null; examples: string[]; uses?: string[] };
type Inventory = { root: string; tokens: Record<string, number>; unresolved: string[]; inUse: Record<Category, { distinct: number; uses: number; fromTokens: number | null; values: Row[] }> };
const run = async (page: import('@playwright/test').Page) => {
  await page.addScriptTag({ path: path.resolve('scripts/clubhouse/audit/probe.js') });
  return page.evaluate(() => (window as unknown as { __chAudit: { inventory: () => unknown } }).__chAudit.inventory()) as Promise<Inventory>;
};
const row = (inv: Inventory, cat: Category, value: string) => inv.inUse[cat].values.find((x) => x.value === value);

test('inventory() lists every painted value, counts it and marks whether a token supplied it', async ({ page }) => {
  await page.setContent(PAGE);
  const inv = await run(page);
  expect(inv.root).toBe('.ch-root');
  expect(inv.tokens.fonts).toBe(2);
  expect(inv.unresolved).toEqual([]);
  expect(row(inv, 'type', '15px / 600')?.token).toBe(true);
  expect(row(inv, 'type', '13px / 500')?.token).toBe(false);
  expect(row(inv, 'color', 'rgb(255, 0, 0)')).toMatchObject({ token: false, uses: ['text'] });
  expect(row(inv, 'color', 'rgb(20, 30, 40)')?.token).toBe(true);
  expect(row(inv, 'spacing', '16px')).toMatchObject({ token: true, uses: ['padding'] });
  expect(row(inv, 'spacing', '10px')?.token).toBe(false);
  expect(row(inv, 'radius', '8px')?.token).toBe(true);            // the nested corner
  expect(row(inv, 'radius', 'capsule')?.token).toBeNull();
  expect(row(inv, 'radius', '7px')).toMatchObject({ token: false });
  expect(row(inv, 'radius', '7px')?.examples[0]).toContain('custom-radius');
  expect(row(inv, 'border', '2px')?.token).toBe(false);
  expect(row(inv, 'shadow', 'rgba(0, 0, 0, 0.3) 0px 4px 12px 0px')?.token).toBe(false);
  expect(inv.inUse.shadow).toMatchObject({ distinct: 2, uses: 2, fromTokens: 0.5 });
  // The resolver's hidden elements are gone.
  expect(await page.locator('.ch-root > div[style*="visibility:hidden"], .ch-root > div[style*="visibility: hidden"]').count()).toBe(0);
});

test('inventory() still lists values when a category has no tokens, marking them unknown', async ({ page }) => {
  await page.setContent('<main class="ch-root" style="--ch-ink: rgb(1, 2, 3)"><p style="color: var(--ch-ink); font: 500 13px sans-serif">Text</p></main>');
  const inv = await run(page);
  expect(inv.unresolved).toEqual(['type', 'spacing', 'radius', 'border', 'shadow']);
  expect(row(inv, 'type', '13px / 500')?.token).toBeNull();
  expect(inv.inUse.type.fromTokens).toBeNull();
  expect(inv.inUse.color.fromTokens).toBe(1);
});
