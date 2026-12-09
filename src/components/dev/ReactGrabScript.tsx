/**
 * React Grab, development only: hover any element on a page and press ⌘C to copy the element plus its React
 * component stack with file:line source locations, ready to paste into Claude ("this card, at
 * src/clubhouse/ui/Surface.tsx:42"). https://github.com/aidenybai/react-grab (MIT)
 *
 * Rendered as an inline <script> in the root <head> so it runs before React hydrates, which is when it must
 * install its instrumentation (the README's `beforeInteractive` placement). Inline rather than the README's
 * unpkg URL because the CSP allows inline scripts but not unpkg, and a pinned local copy beats a CDN.
 *
 * Production: renders nothing, and the file is never read. `HELM_REACT_GRAB=0 npm run dev` turns it off.
 * Server component (no 'use client'): it only emits markup.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function ReactGrabScript() {
  if (process.env.NODE_ENV !== 'development' || process.env.HELM_REACT_GRAB === '0') return null;
  let code: string;
  try {
    code = readFileSync(join(process.cwd(), 'node_modules/react-grab/dist/index.global.js'), 'utf8');
  } catch {
    return null; // not installed in this checkout: the page works without it
  }
  return <script id="react-grab" dangerouslySetInnerHTML={{ __html: code }} />;
}
