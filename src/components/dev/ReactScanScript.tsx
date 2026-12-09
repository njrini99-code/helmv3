/**
 * React Scan, development only and opt-in: outlines every component as it re-renders, so a re-render that should
 * not happen (a whole roster repainting when one row changes) is visible on the page. Its toolbar pauses and
 * resumes scanning. Pairs with React Grab: React Scan shows what re-rendered, React Grab names its file:line.
 * https://github.com/aidenybai/react-scan (MIT)
 *
 * Off unless `npm run dev:scan`: the outlines are noisy for everyday work. That script fetches the pinned bundle
 * into `.helm/vendor/` (scripts/fetch-react-scan.mjs says why it is not a devDependency) and starts dev with
 * `HELM_REACT_SCAN=1`. Same placement as ReactGrabScript and for the same reasons: an inline <script> in the root
 * <head> that runs before React hydrates (the README's `beforeInteractive`), inlined because the CSP blocks unpkg.
 *
 * Production: renders nothing, and the file is never read. Server component: it only emits markup.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function ReactScanScript() {
  if (process.env.NODE_ENV !== 'development' || process.env.HELM_REACT_SCAN !== '1') return null;
  let code: string;
  try {
    code = readFileSync(join(process.cwd(), '.helm/vendor/react-scan-0.5.7/auto.global.js'), 'utf8');
  } catch {
    return null; // not fetched in this checkout: the page works without it
  }
  return <script id="react-scan" dangerouslySetInnerHTML={{ __html: code }} />;
}
