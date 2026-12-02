import { test, expect } from '@playwright/test';
import path from 'node:path';

/**
 * window.__chAudit.system() (scripts/clubhouse/audit/probe.js): the rendered design-system conformance report. A fixed
 * page with its own `--ch-*` tokens, one element on the system and one off it in each category, so the report must
 * name exactly the off-system values. Needs no server (setContent), and runs in both engines.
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
  .off-type { font: 500 13px/18px sans-serif; }
  .off-color { color: rgb(255, 0, 0); }
  .off-space { padding: 10px; }
  .off-radius { border-radius: 7px; height: 40px; }
  .off-border { border: 2px solid var(--ch-edge); }
  .off-shadow { box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3); height: 20px; }
</style></head><body><main class="ch-root">
  <div class="on">On system<div class="nested">Nested</div><div class="pill"></div></div>
  <p class="off-type">Off type</p>
  <p class="off-color">Off color</p>
  <div class="off-space">Off space</div>
  <div class="off-radius"></div>
  <div class="off-border"></div>
  <div class="off-shadow"></div>
</main></body></html>`;

test('system() names each off-system value and nothing on the system', async ({ page }) => {
  await page.setContent(PAGE);
  await page.addScriptTag({ path: path.resolve('scripts/clubhouse/audit/probe.js') });
  const report = await page.evaluate(() => (window as unknown as { __chAudit: { system: () => unknown } }).__chAudit.system()) as {
    root: string;
    tokens: Record<string, number>;
    findings: Record<Category, { value: string; count: number; examples: string[] }[]>;
    conformance: Record<string, number | null>;
    unresolved: string[];
  };
  const values = (cat: Category) => report.findings[cat].map((f) => f.value);
  expect(report.root).toBe('.ch-root');
  expect(report.tokens.fonts).toBe(2);
  expect(values('type')).toEqual(['13px / 500']);
  expect(values('color')).toEqual(['text rgb(255, 0, 0)']);
  expect(values('spacing')).toEqual(['padding 10px']);
  expect(values('radius')).toEqual(['7px']);
  expect(values('border')).toEqual(['2px']);
  expect(values('shadow')).toEqual(['rgba(0, 0, 0, 0.3) 0px 4px 12px 0px']);
  expect(report.findings.radius[0]?.examples[0]).toContain('off-radius');
  expect(report.conformance.shadow).toBe(0.5);
  expect(report.unresolved).toEqual([]);
  // The resolver's hidden elements are gone.
  expect(await page.locator('.ch-root > div[style*="visibility:hidden"], .ch-root > div[style*="visibility: hidden"]').count()).toBe(0);
});

test('system() skips and names a category whose tokens do not resolve', async ({ page }) => {
  await page.setContent('<main class="ch-root" style="--ch-ink: rgb(1, 2, 3)"><p style="color: var(--ch-ink); font: 500 13px sans-serif">Text</p></main>');
  await page.addScriptTag({ path: path.resolve('scripts/clubhouse/audit/probe.js') });
  const report = await page.evaluate(() => (window as unknown as { __chAudit: { system: () => unknown } }).__chAudit.system()) as {
    unresolved: string[];
    conformance: Record<string, number | null>;
  };
  expect(report.unresolved).toEqual(['type', 'spacing', 'radius', 'border', 'shadow']);
  expect(report.conformance.type).toBeNull();
  expect(report.conformance.color).toBe(1);
});
