import { describe, it, after } from 'node:test';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from '../../../eslint-rules/clubhouse-input-keyboard.mjs';

// The ESLint rule behind layer 2 of the input-keyboards test method (2026-12-03): a raw Clubhouse field names its
// keyboard and its return key, and a field named like a number opens the digit pad. Pins what it finds and what it
// must leave alone: a rule that fires on a date picker or a location field gets switched off.
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.afterAll = after;

const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});
const filename = 'src/clubhouse/screens/x/X.tsx';

tester.run('clubhouse-input-keyboard', rule, {
  valid: [
    // The primitives: the kind sets everything.
    { filename, code: `<Input kind="text" className="ch-input" value={v} />` },
    { filename, code: `<Textarea kind="notes" className="ch-textarea" />` },
    { filename, code: `<Input kind="numeric" id="ch-score" aria-label="Score" />` },
    { filename, code: `<Input kind={meters ? 'decimal' : 'numeric'} aria-label="Yards to the pin" />` },
    { filename, code: `<Input kind="text" id={\`\${ids}-where\`} placeholder="Lakeside range" />` },
    { filename, code: `<GateInput kind="one-time-code" id="code" label="Team code" />` },
    // A component without a kind is not a field (ui/Field is a frame).
    { filename, code: `<Field label="Strokes">{(c) => <Input kind="numeric" {...c} />}</Field>` },
    // A raw field that says it all.
    { filename, code: `<input type="text" inputMode="text" enterKeyHint="done" aria-label="Date" />` },
    { filename, code: `<input type="email" enterKeyHint="next" />` },
    { filename, code: `<textarea inputMode="text" enterKeyHint="enter" />` },
    { filename, code: `<input inputMode="numeric" enterKeyHint="done" aria-label={\`\${p.name}, hole \${h}, par \${par}\`} />` },
    { filename, code: `<input type="number" enterKeyHint="done" name="strokes" />` },
    { filename, code: `<input inputMode={metric ? 'decimal' : 'numeric'} enterKeyHint="next" id="yardage" />` },
    // No keyboard at all.
    { filename, code: `<input type="checkbox" checked={on} />` },
    { filename, code: `<input type="date" aria-label="Range start" />` },
    { filename, code: `<input type="file" accept="image/*" />` },
    // A numeric word inside a longer one is not that word ("compare", "placeholder", "scoreboard").
    { filename, code: `<Input kind="search" aria-label="Compare scoreboards" />` },
  ],
  invalid: [
    { filename, code: `<input className="ch-input" />`, errors: [{ messageId: 'keyboard' }, { messageId: 'enterKeyHint' }] },
    { filename, code: `<textarea className="ch-textarea" enterKeyHint="enter" />`, errors: [{ messageId: 'keyboard' }] },
    { filename, code: `<input type="email" />`, errors: [{ messageId: 'enterKeyHint' }] },
    // A dynamic type proves nothing; a spread can't be read.
    { filename, code: `<input type={type} enterKeyHint="next" />`, errors: [{ messageId: 'keyboard' }] },
    { filename, code: `<input {...props} />`, errors: [{ messageId: 'keyboard' }, { messageId: 'enterKeyHint' }] },
    // Named like a number, opening the letters.
    { filename, code: `<input inputMode="text" enterKeyHint="next" aria-label="Strokes" />`, errors: [{ messageId: 'numeric', data: { word: 'strokes' } }] },
    { filename, code: `<input type="text" inputMode="text" enterKeyHint="done" id="hole-yardage" />`, errors: [{ messageId: 'numeric' }] },
    { filename, code: `<Input kind="text" aria-label={\`\${name}, putts\`} />`, errors: [{ messageId: 'numeric', data: { word: 'putts' } }] },
    { filename, code: `<Input kind="text" id="finish-place" />`, errors: [{ messageId: 'numeric', data: { word: 'place' } }] },
    { filename, code: `<FieldRow kind="text" id="practiceMinutes" label="Length" />`, errors: [{ messageId: 'numeric', data: { word: 'minutes' } }] },
    { filename, code: `<Textarea kind="notes" name="score" />`, errors: [{ messageId: 'numeric' }] },
  ],
});
