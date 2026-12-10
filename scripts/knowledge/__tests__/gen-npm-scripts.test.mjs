import { describe, it, expect } from 'vitest';
import { headerSummary, render, WARN } from '../gen-npm-scripts.mjs';

const files = {
  'block.mjs': '#!/usr/bin/env node\n/**\n * block.mjs — check the thing. Second sentence\n * is dropped.\n *\n * Usage: node block.mjs\n */\n',
  'lines.sh': '#!/usr/bin/env bash\n# Start the local stack.\n# More detail.\n\nset -e\n',
  'prefixed.mjs': '/**\n * `npm run x:y`: search the registry before building.\n */\n',
  'none.mjs': "import x from 'y';\n",
};
const read = (p) => {
  const hit = Object.keys(files).find((f) => p.endsWith(`/scripts/${f}`));
  return hit ? files[hit] : null;
};

describe('headerSummary', () => {
  it('takes the first sentence of a block comment and drops the file-name prefix', () => {
    expect(headerSummary('node scripts/block.mjs --flag', read)).toBe('Check the thing.');
  });
  it('reads leading # comment lines of a shell script', () => {
    expect(headerSummary('bash scripts/lines.sh', read)).toBe('Start the local stack.');
  });
  it('drops an `npm run name`: prefix', () => {
    expect(headerSummary('node scripts/prefixed.mjs', read)).toBe('Search the registry before building.');
  });
  it('returns null without a header comment or a script file', () => {
    expect(headerSummary('node scripts/none.mjs', read)).toBeNull();
    expect(headerSummary('vercel doctor', read)).toBeNull();
  });
});

describe('render', () => {
  it('lists every script once, grouped, with warnings first', () => {
    const md = render({ dev: 'node scripts/dev.mjs', 'golf:coach-welcome': 'node x', chain: 'npm run a && npm run b' });
    expect(md.match(/^\| `/gm)).toHaveLength(3);
    expect(md).toContain('## Develop and build');
    expect(md).toContain(`**${WARN['golf:coach-welcome']}**`);
    expect(md).toContain('| `chain` | Runs `a`, `b`. |');
  });
});
