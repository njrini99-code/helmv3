import { describe, expect, it } from 'vitest';
import { titleFromAnswer, titleFromQuestion, trimAtWord, TITLE_MAX, UNTITLED } from '../conversation-title';

describe('trimAtWord', () => {
  it('leaves a short text alone and cuts a long one at a word with an ellipsis', () => {
    expect(trimAtWord('Short enough', 60)).toBe('Short enough');
    const cut = trimAtWord('How is Cole Bennett putting over the last ten rounds compared with his season', 40);
    expect(cut.length).toBeLessThanOrEqual(40);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).toBe('How is Cole Bennett putting over the…');
    // Never mid-word.
    expect('How is Cole Bennett putting over the last ten rounds compared with his season'.startsWith(cut.slice(0, -1))).toBe(true);
  });

  it('cuts one very long word where it stands', () => {
    expect(trimAtWord('x'.repeat(100), 20)).toHaveLength(20);
  });
});

describe('titleFromQuestion', () => {
  it('is the question cut at a word boundary, never at 60 characters mid-word', () => {
    const title = titleFromQuestion('How is Cole Bennett putting over the last 10 rounds, and is it better than his season?');
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(title).not.toMatch(/\bl…$/);
    expect(title.endsWith('…')).toBe(true);
  });

  it('names an empty question as a new conversation', () => {
    expect(titleFromQuestion('   ')).toBe(UNTITLED);
  });
});

describe('titleFromAnswer', () => {
  const question = 'How is Cole Bennett putting over the last 10 rounds?';

  it('uses the first sentence of the answer, without markers or markdown', () => {
    expect(titleFromAnswer(question, 'Cole is gaining **0.4 strokes** per round on the greens [e1] over his last 10. His three-putts are down.')).toBe('Cole is gaining 0.4 strokes per round on the greens over his…');
  });

  it('tells chats about one player apart by what each answer said', () => {
    const a = titleFromAnswer(question, 'Cole three-putted 7 times in his last 10 rounds [e2], most of them from over 30 feet.');
    const b = titleFromAnswer(question, 'Cole holes 91% of his putts inside 3 feet [e1], which is above the Tour benchmark.');
    expect(a).not.toBe(b);
  });

  it('keeps a title to the answer’s limit', () => {
    expect(titleFromAnswer(question, `${'Strokes gained putting has been steady '.repeat(5)}.`).length).toBeLessThanOrEqual(64);
  });

  it('falls back to the question when the answer says nothing to name the chat by', () => {
    expect(titleFromAnswer(question, 'I don’t have that recorded for him.')).toBe(titleFromQuestion(question));
    expect(titleFromAnswer(question, 'There are no rounds yet.')).toBe(titleFromQuestion(question));
    expect(titleFromAnswer(question, 'Yes.')).toBe(titleFromQuestion(question));
    expect(titleFromAnswer(question, '')).toBe(titleFromQuestion(question));
  });

  it('skips a heading and reads the first paragraph of prose', () => {
    expect(titleFromAnswer(question, '## Putting\n\nCole is putting well over the last ten rounds.')).toBe('Cole is putting well over the last ten rounds');
  });
});
