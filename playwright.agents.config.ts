import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright Test Agents (planner, generator, healer in .claude/agents/playwright-test-*.md) run against this
 * config through the `playwright-test` MCP server. It never starts a server: point CH_BASE at a running
 * `npm run dev` (default port 3000). Signed in from a minted staging session, never a typed password:
 *   node scripts/clubhouse/audit/session.mjs --role coach --base "$CH_BASE" --out .auth/staging-agents.json
 * Generated tests land in e2e/agents/; plans in specs/. Regenerate the agent files after a Playwright upgrade:
 *   CH_BASE=http://127.0.0.1:3000 npx playwright init-agents --loop=claude --config playwright.agents.config.ts
 * then restore .mcp.json (init-agents overwrites it) and keep only its `playwright-test` entry.
 */
const state = process.env.HELM_AGENT_STATE ?? '.auth/staging-agents.json';

export default defineConfig({
  testDir: './e2e/agents',
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.CH_BASE ?? 'http://127.0.0.1:3000',
    storageState: existsSync(state) ? state : undefined,
    trace: 'retain-on-failure',
    locale: 'en-US',
    timezoneId: 'America/New_York',
  },
  projects: [
    { name: 'phone', use: { ...devices['iPhone 17 Pro'] } },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 932 } } },
  ],
});
