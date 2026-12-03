import { describe, expect, it } from 'vitest';
import { buildSuggestionEmail, escapeHtml, suggestionPlace, suggestionText, type SuggestionEmailInput } from '../suggestion';

/** Send a suggestion (CH-1913): the owner's email and the checks on what the browser sends. */
const base: SuggestionEmailInput = {
  text: 'Let me filter rounds by course',
  name: 'Dana Reyes',
  role: 'coach',
  teamName: 'UNCW Women’s Golf',
  email: 'dana@school.edu',
  userId: '6b1f3c1e-2a7d-4b8e-9f00-1234567890ab',
  page: 'P011',
  route: '/golf/dashboard/rounds',
  platform: 'ios-app',
  release: 'abc1234',
  at: new Date('2026-12-01T21:44:09Z'),
};

describe('buildSuggestionEmail', () => {
  it('names the sender, role and team in the subject', () => {
    expect(buildSuggestionEmail(base).subject).toBe('Suggestion from Dana Reyes (Coach, UNCW Women’s Golf)');
    expect(buildSuggestionEmail({ ...base, role: 'player', name: 'Jo Kim', teamName: null }).subject).toBe('Suggestion from Jo Kim (Player, No team)');
  });

  it('marks a non-production send in the subject', () => {
    expect(buildSuggestionEmail({ ...base, envLabel: 'preview' }).subject).toBe('[preview] Suggestion from Dana Reyes (Coach, UNCW Women’s Golf)');
  });

  it('keeps line breaks out of the subject, so a name cannot add a header', () => {
    const { subject } = buildSuggestionEmail({ ...base, name: 'Dana\r\nBcc: x@evil.test', teamName: 'A\nB' });
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject).toBe('Suggestion from Dana Bcc: x@evil.test (Coach, A B)');
  });

  it('carries the suggestion and every detail in the text body', () => {
    const { text } = buildSuggestionEmail(base);
    expect(text.startsWith('Let me filter rounds by course\n')).toBe(true);
    for (const line of [
      'From: Dana Reyes',
      'Role: Coach',
      'Team: UNCW Women’s Golf',
      'Email: dana@school.edu',
      'User id: 6b1f3c1e-2a7d-4b8e-9f00-1234567890ab',
      'Screen: P011 · /golf/dashboard/rounds',
      'Platform: iOS app',
      'Release: abc1234',
      'Sent: 2026-12-01 21:44 UTC',
      'Reply to this email to answer them.',
    ]) {
      expect(text).toContain(line);
    }
  });

  it('escapes every user-supplied value in the HTML body', () => {
    const { html } = buildSuggestionEmail({
      ...base,
      text: '<script>alert(1)</script> & "quotes"',
      name: '<b>Dana</b>',
      teamName: 'O’Neil <Team>',
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Dana</b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;');
    expect(html).toContain('&lt;b&gt;Dana&lt;/b&gt;');
    expect(html).toContain('O’Neil &lt;Team&gt;');
    expect(html).toContain('dana@school.edu');
    expect(html).toContain('2026-12-01 21:44 UTC');
  });

  it('says so when the screen, platform, release or email are unknown', () => {
    const { text } = buildSuggestionEmail({ ...base, page: null, route: null, platform: null, release: null, email: null });
    expect(text).toContain('Screen: Unknown');
    expect(text).toContain('Platform: Unknown');
    expect(text).toContain('Release: Not set');
    expect(text).toContain('Email: None on the account');
    expect(text).not.toContain('Reply to this email');
  });

  it('escapeHtml covers the five HTML characters', () => {
    expect(escapeHtml(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;');
  });
});

describe('what the browser sends', () => {
  it('trims the text and reads a non-string as empty', () => {
    expect(suggestionText('  hello \n')).toBe('hello');
    expect(suggestionText(42)).toBe('');
  });

  it('keeps a page, route and platform that fit their patterns, and drops the rest', () => {
    expect(suggestionPlace({ page: 'P003', route: '/golf/dashboard/rounds/[id]', platform: 'desktop' })).toEqual({
      page: 'P003',
      route: '/golf/dashboard/rounds/[id]',
      platform: 'desktop',
    });
    expect(suggestionPlace({ page: 'P3<x>', route: 'https://evil.test', platform: 'windows' })).toEqual({ page: null, route: null, platform: null });
    expect(suggestionPlace({ route: `/golf/${'a'.repeat(130)}` }).route).toBeNull();
  });
});
