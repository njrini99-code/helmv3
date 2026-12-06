/**
 * clubhouse-input-keyboard — every Clubhouse text field says which iPhone keyboard it opens and what its return key
 * does (UI constitution Article VII "Inputs the keyboard understands", Article II 1.3.5; layer 2 of the
 * 2026-12-03 input-keyboards test method).
 *
 * A field takes `ui/Input` or `ui/Textarea`, whose `kind` prop is required (the type system holds that). The few raw
 * fields left (a primitive that owns its own Return, a date picker's typed box) are held here instead. The rule
 * reports, in src/clubhouse TSX:
 *
 *   - a raw `<input>` or `<textarea>` with no `inputMode` and no semantic `type` (email, tel, url, search, password,
 *     number): iOS then guesses the keyboard, and it guesses the letters;
 *   - a raw field with no `enterKeyHint`: the return key reads "return" whatever it does;
 *   - a field whose name reads as a number (score, strokes, putts, yards, par, hole, place, minutes, hours, reps, …:
 *     its `name`, `id` or `aria-label`) that does not open the digit pad: a raw field without
 *     `inputMode="numeric" | "decimal"` (or `type="number"`), or a component given a `kind` that is not numeric,
 *     decimal or one-time-code.
 *
 * Checkboxes, radios, ranges, files, colours, buttons and the native date and time pickers open no keyboard and are
 * left alone. A spread can't be read, so a raw field that spreads its props still needs the attributes written out.
 *
 * Options: [{ numericNames?: string[], components?: string[] }]
 * `components` are the field components whose `kind` is checked against a numeric name (default: ui/Input's two
 * and the auth and settings wrappers).
 */

const NO_KEYBOARD = new Set(['checkbox', 'radio', 'range', 'file', 'color', 'hidden', 'submit', 'button', 'reset', 'image', 'date', 'time', 'datetime-local', 'month', 'week']);
const SEMANTIC = new Set(['email', 'tel', 'url', 'search', 'password', 'number']);
const DIGIT_KINDS = new Set(['numeric', 'decimal', 'one-time-code']);

export const NUMERIC_NAMES = ['score', 'scores', 'strokes', 'putts', 'yard', 'yards', 'yardage', 'par', 'hole', 'holes', 'place', 'minutes', 'mins', 'hours', 'hrs', 'reps', 'credits', 'attempts', 'slope', 'handicap'];
export const FIELD_COMPONENTS = ['Input', 'Textarea', 'GateInput', 'PasswordInput', 'Field', 'FieldRow'];

function attr(node, name) {
  return (node.attributes ?? []).find((a) => a.type === 'JSXAttribute' && a.name?.name === name) ?? null;
}

/** The literal string an attribute holds, `undefined` when it is an expression, `null` when it is absent. */
function literal(node, name) {
  const a = attr(node, name);
  if (!a) return null;
  if (!a.value) return '';
  if (a.value.type === 'Literal') return String(a.value.value);
  if (a.value.type === 'JSXExpressionContainer') {
    const x = a.value.expression;
    if (x.type === 'Literal' && typeof x.value === 'string') return x.value;
    if (x.type === 'TemplateLiteral' && x.expressions.length === 0) return x.quasis[0].value.cooked;
  }
  return undefined;
}

/** The words a field is known by: the static text of its name, id and aria-label (a template's fixed parts). */
function nameWords(node) {
  const parts = [];
  for (const n of ['name', 'id', 'aria-label']) {
    const a = attr(node, n);
    if (!a?.value) continue;
    if (a.value.type === 'Literal') parts.push(String(a.value.value));
    else if (a.value.type === 'JSXExpressionContainer') {
      const x = a.value.expression;
      if (x.type === 'Literal' && typeof x.value === 'string') parts.push(x.value);
      if (x.type === 'TemplateLiteral') parts.push(...x.quasis.map((q) => q.value.cooked));
    }
  }
  return parts
    .join(' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
}

/** Whether an attribute's value (a literal, or an expression's source) names one of `words`. */
function namesOneOf(context, node, name, words) {
  const a = attr(node, name);
  if (!a) return false;
  const lit = literal(node, name);
  if (typeof lit === 'string') return words.has(lit);
  const text = context.sourceCode.getText(a.value);
  return [...words].some((w) => text.includes(`'${w}'`) || text.includes(`"${w}"`));
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Every Clubhouse text field names its iPhone keyboard and return key; a numeric-named field opens the digit pad.',
    },
    messages: {
      keyboard:
        'Say which keyboard this <{{tag}}> opens: use <Input kind=…> or <Textarea kind=…> from ui/Input, or give it an inputMode (or a semantic type). Without one iOS guesses the letters.',
      enterKeyHint: 'Give this <{{tag}}> an enterKeyHint ("next", "done", "go", "send", "search" or "enter") that says what Return does, or use ui/Input, whose kind sets one.',
      numeric: '"{{word}}" reads as a number, but this field does not open the digit pad: use kind="numeric" (or "decimal"), or inputMode="numeric" on a raw field.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          numericNames: { type: 'array', items: { type: 'string' } },
          components: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = context.options[0] ?? {};
    const numeric = new Set(opts.numericNames ?? NUMERIC_NAMES);
    const components = new Set(opts.components ?? FIELD_COMPONENTS);
    const numericWord = (node) => nameWords(node).find((w) => numeric.has(w)) ?? null;

    return {
      JSXOpeningElement(node) {
        if (node.name?.type !== 'JSXIdentifier') return;
        const tag = node.name.name;

        if (components.has(tag)) {
          if (!attr(node, 'kind')) return;
          const word = numericWord(node);
          if (word && !namesOneOf(context, node, 'kind', DIGIT_KINDS)) context.report({ node, messageId: 'numeric', data: { word } });
          return;
        }

        if (tag !== 'input' && tag !== 'textarea') return;
        const type = tag === 'input' ? literal(node, 'type') : null;
        if (typeof type === 'string' && NO_KEYBOARD.has(type)) return;

        const hasMode = attr(node, 'inputMode') !== null;
        if (!hasMode && !(typeof type === 'string' && SEMANTIC.has(type))) context.report({ node, messageId: 'keyboard', data: { tag } });
        if (attr(node, 'enterKeyHint') === null) context.report({ node, messageId: 'enterKeyHint', data: { tag } });

        const word = numericWord(node);
        if (word && !(type === 'number' || namesOneOf(context, node, 'inputMode', new Set(['numeric', 'decimal'])))) {
          context.report({ node, messageId: 'numeric', data: { word } });
        }
      },
    };
  },
};
