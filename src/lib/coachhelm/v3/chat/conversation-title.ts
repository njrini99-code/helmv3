import { stripReadMarkers } from './read-markers';
import { splitSentencesBefore } from '@/lib/utils/sentences';

/**
 * The title of a chat in History.
 *
 * It used to be the first 60 characters of the first question, cut wherever the 60th fell, so a coach with seven chats about one player
 * saw seven rows reading "How is Cole Bennett putting over the l..." (audit 2026-12-02, finding 2). The title now comes from the first
 * ANSWER: its opening sentence is what the chat turned out to be about. No model call: the sentence is already written, and a title is not
 * worth a second paid call. Where the answer gives nothing usable (a refusal, a one-word reply, an error) the first question is used,
 * trimmed at a word boundary and never mid-word.
 */
export const TITLE_MAX = 60;
const ANSWER_TITLE_MAX = 64;
const ANSWER_TITLE_MIN = 12;
export const UNTITLED = 'New conversation';

/** Words the model opens with when it has nothing to say about the question: a title made from them would name nothing. */
const EMPTY_OPENERS = /^(i can[’']?t|i could[n’']?t|i don[’']?t|i do not|i am unable|i[’']m unable|sorry|unfortunately|there is no |there are no |no data|nothing )/i;

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** `text` cut at the last word that fits in `max` characters, with an ellipsis only where something was cut. */
export function trimAtWord(text: string, max: number): string {
  const clean = collapse(text);
  if (clean.length <= max) return clean;
  const room = max - 1;
  const cut = clean.slice(0, room + 1);
  const space = cut.lastIndexOf(' ');
  // A single word longer than the room is cut where it stands: there is no boundary to prefer.
  const head = space >= Math.floor(room / 2) ? cut.slice(0, space) : clean.slice(0, room);
  return `${head.replace(/[\s,;:.\-–—]+$/, '')}…`;
}

/** The first question as a title: its own words, cut at a word boundary. */
export function titleFromQuestion(question: string): string {
  const clean = collapse(question);
  return clean ? trimAtWord(clean, TITLE_MAX) : UNTITLED;
}

/** An answer's prose with its markdown, links and read markers taken out, first paragraph only. */
function plainFirstParagraph(answer: string): string {
  const first = stripReadMarkers(answer)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    // A heading line names a section, not the chat: the first paragraph of prose is what the answer says.
    .find((p) => p.length > 0 && !/^#{1,6}\s/.test(p));
  if (!first) return '';
  return collapse(
    first
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*•]\s+/gm, '')
      .replace(/(\*\*|__|\*|_|`)/g, ''),
  );
}

/**
 * The title for a chat once its first answer is in. `answer` is the answer's words; `question` is the fallback.
 * Returns the question's title when the answer's opening says nothing a coach could tell chats apart by.
 */
export function titleFromAnswer(question: string, answer: string): string {
  const paragraph = plainFirstParagraph(answer);
  // The first sentence: up to a full stop, question mark or exclamation mark that is followed by a space and a new sentence.
  const sentence = splitSentencesBefore(paragraph, `A-Z0-9“"'‘(`)[0]?.trim() ?? '';
  const words = sentence.replace(/[.!?]+$/, '').trim();
  if (words.length < ANSWER_TITLE_MIN || EMPTY_OPENERS.test(words)) return titleFromQuestion(question);
  return trimAtWord(words, ANSWER_TITLE_MAX);
}
