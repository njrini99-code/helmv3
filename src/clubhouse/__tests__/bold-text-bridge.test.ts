import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * NA-9 (owner pick, 3 Dec 2026): iOS Bold Text, honoured in the app. WebKit gives the page no signal for it, so the app
 * mirrors UIAccessibility.isBoldTextEnabled as `html[data-bold-text]`, the Reduce Transparency way (C4), and the
 * tokens step every text role up a weight under it. A build without the Swift half never sets the attribute, so the
 * web half is inert until an App Store build carries it. This pins the two halves to the same name, and the chrome cap.
 */
const swift = readFileSync(join(process.cwd(), 'ios/App/App/GolfBridgeViewController.swift'), 'utf8');
const tokens = readFileSync(join(process.cwd(), 'src/clubhouse/styles/tokens.css'), 'utf8');

describe('the Bold Text bridge (NA-9)', () => {
  it('the app reads the setting, at load and when it changes, before first paint', () => {
    expect(swift).toContain('UIAccessibility.isBoldTextEnabled');
    expect(swift).toContain('UIAccessibility.boldTextStatusDidChangeNotification');
    expect(swift).toMatch(/replaceUserScript\(marker: Self\.boldTextMarker/);
    expect(swift).toMatch(/removeObserver\(observer\) \}\n[^\n]*boldTextObserver/);
  });

  it('sets and clears the attribute the tokens read', () => {
    expect(swift).toContain("setAttribute('data-bold-text', '')");
    expect(swift).toContain("removeAttribute('data-bold-text')");
    expect(tokens).toMatch(/:root\[data-bold-text\] \[data-ui='clubhouse'\] \{[^}]*--ch-type-body: 600 /);
    expect(tokens).toMatch(/:root\[data-bold-text\] \[data-ui='clubhouse'\] \{[^}]*--ch-fw-400: 600;/);
  });
});

describe('reading text past XXL (NA-9)', () => {
  it('the five reading roles read the uncapped scale; chrome re-declares them on the capped one', () => {
    for (const role of ['headline', 'body', 'callout', 'footnote', 'caption']) {
      expect(tokens).toMatch(new RegExp(`--ch-type-${role}: \\d{3} calc\\(\\d+ \\* var\\(--ch-type-k-read\\)\\)`));
    }
    expect(tokens).toMatch(/--ch-type-k-read: calc\(var\(--ch-type-scale-read, var\(--ch-type-scale, 1\)\) \* 1rem \/ 16\);/);
    const chrome = tokens.slice(tokens.indexOf("[data-ui='clubhouse'] :is(.ch-pbar, .ch-topbar, .ch-dock, .ch-strip"));
    expect(chrome.slice(0, chrome.indexOf('}'))).toMatch(/--ch-type-body: 400 calc\(15 \* var\(--ch-type-k\)\)/);
  });

  it('the figure and step tokens stay on the capped scale', () => {
    expect(tokens).toMatch(/--ch-type-figure: \d{3} calc\(\d+ \* var\(--ch-type-k\)\)/);
    expect(tokens).not.toMatch(/--ch-type-(?:\d+|figure|large-title|title)[a-z-]*: [^;]*--ch-type-k-read/);
  });
});
