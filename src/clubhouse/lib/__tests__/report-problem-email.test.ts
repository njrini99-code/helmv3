import { describe, expect, it } from 'vitest';
import { buildProblemReportEmail, reportMessage, reportSteps, REPORT_MAX, type ProblemReportEmailInput } from '../report-problem-email';

/** Report a problem's owner email (CH-1912): what it carries, what it never carries, and the masking it shares with Sentry. */
const base: ProblemReportEmailInput = {
  text: 'The 7th hole shows a 9 but I made a 5',
  role: 'player',
  userId: '6b1f3c1e-2a7d-4b8e-9f00-1234567890ab',
  page: 'P011',
  route: '/golf/dashboard/rounds',
  platform: 'ios-app',
  steps: ['open rounds', 'tap: Round 12'],
  release: 'abc1234',
  at: new Date('2026-12-03T13:44:09Z'),
};

describe('buildProblemReportEmail', () => {
  it('puts the role and the first words in the subject', () => {
    expect(buildProblemReportEmail(base).subject).toBe('Problem report (Player): The 7th hole shows a 9 but I made a 5');
    expect(buildProblemReportEmail({ ...base, role: 'coach' }).subject).toBe('Problem report (Coach): The 7th hole shows a 9 but I made a 5');
    expect(buildProblemReportEmail({ ...base, role: null }).subject).toBe('Problem report (Unknown role): The 7th hole shows a 9 but I made a 5');
  });

  it('cuts a long report short in the subject and keeps line breaks out of it', () => {
    const { subject } = buildProblemReportEmail({ ...base, text: `First line\r\nBcc: x@evil.test ${'word '.repeat(40)}` });
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject.endsWith('…')).toBe(true);
    expect(subject.length).toBeLessThanOrEqual('Problem report (Player): '.length + 60);
  });

  it('marks a non-production send in the subject', () => {
    expect(buildProblemReportEmail({ ...base, envLabel: 'preview' }).subject.startsWith('[preview] Problem report (Player): ')).toBe(true);
  });

  it('carries the report, the steps in order and every detail in the text body', () => {
    const { text } = buildProblemReportEmail(base);
    expect(text.startsWith('The 7th hole shows a 9 but I made a 5\n')).toBe(true);
    expect(text).toContain('Last steps, oldest first:\n1. open rounds\n2. tap: Round 12');
    for (const line of ['Role: Player', `User id: ${base.userId}`, 'Screen: P011 · /golf/dashboard/rounds', 'Platform: iOS app', 'Release: abc1234', 'Sent: 2026-12-03 13:44 UTC']) {
      expect(text).toContain(line);
    }
  });

  it('never carries a name, an email or a reply line', () => {
    const { text, html } = buildProblemReportEmail(base);
    for (const body of [text, html]) {
      expect(body).not.toMatch(/From:|Email:|Team:|Reply to this email/);
    }
    expect(text).toContain('The form promises no name or email, so none is sent.');
  });

  it('says so when the screen, platform, release or steps are unknown', () => {
    const { text, html } = buildProblemReportEmail({ ...base, page: null, route: null, platform: null, release: null, steps: [] });
    expect(text).toContain('Screen: Unknown');
    expect(text).toContain('Platform: Unknown');
    expect(text).toContain('Release: Not set');
    expect(text).toContain('Last steps, oldest first:\nNone recorded');
    expect(html).toContain('None recorded');
  });

  it('escapes every user-supplied value in the HTML body', () => {
    const { html } = buildProblemReportEmail({ ...base, text: '<script>alert(1)</script> & "q"', steps: ['<img src=x onerror=1>'] });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot;');
    expect(html).toContain('<li>&lt;img src=x onerror=1&gt;</li>');
  });
});

describe('reportMessage and reportSteps', () => {
  it('masks emails in the words and cuts them to the limit after masking', () => {
    expect(reportMessage('  Coach said email nick@example.com about it ')).toBe('Coach said email n***@example.com about it');
    expect(reportMessage('x'.repeat(REPORT_MAX + 50))).toHaveLength(REPORT_MAX);
    expect(reportMessage(undefined)).toBe('');
  });

  it('keeps the last 12 string steps, each on one line, masked and cut to 120', () => {
    const steps = reportSteps([...Array.from({ length: 14 }, (_, i) => `step ${i + 1}`), 42, null, ' tap:\n Save  ', 'mail jo@x.com', 'y'.repeat(200)]);
    expect(steps).toHaveLength(12);
    expect(steps.at(-3)).toBe('tap: Save');
    expect(steps.at(-2)).toBe('mail j***@x.com');
    expect(steps.at(-1)).toHaveLength(120);
    expect(reportSteps('not a list')).toEqual([]);
  });
});
