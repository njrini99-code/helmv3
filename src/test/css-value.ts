/**
 * Compare a style the code wrote with the value a test expects by what it means, not how it is spelled.
 *
 * From jsdom 29 (and fully in 31) the CSSOM parses whatever is written to `element.style` and reads it back the way a
 * browser does, so the same declaration can come back spelled differently from how the code wrote it:
 *   - a unitless zero length gains its unit: `0 338px` reads `0px 338px`, `minmax(0, 1fr)` reads `minmax(0px, 1fr)`;
 *   - a trailing zero `translate` y is dropped: `100px 0` reads `100px` (y defaults to 0);
 *   - redundant `inset()` sides collapse: `inset(0 0 100% 0)` reads `inset(0px 0px 100%)`;
 *   - two position keywords come back horizontal first: `bottom right` reads `right bottom`;
 *   - a box-shadow puts its color first and drops a zero blur: `inset 0 1px 0 c` reads `c 0px 1px inset`;
 *   - numbers keep 6 significant digits: `54.166666666666664%` reads `54.1667%`, `52.00px` reads `52px`.
 * Each pair is the same CSS. Passing the expected value through the same serializer compares meaning: a value the
 * code got wrong still fails, and the assertion holds under either serializer.
 */
export function cssValue(property: string, value: string): string {
  const probe = document.createElement('div');
  probe.style.setProperty(property, value);
  const out = probe.style.getPropertyValue(property);
  // An invalid expected value would serialize to '' and silently match a property the code never set.
  if (value.trim() !== '' && out === '') throw new Error(`cssValue: ${JSON.stringify(value)} is not a valid ${property}`);
  return out;
}

/**
 * The most a number read back from the CSSOM can differ from the one written, relative to its size: it keeps 6
 * significant digits (`Number(n.toPrecision(6))`, as browsers do), so half a unit in the sixth digit.
 */
export const CSS_NUMBER_REL_ERROR = 5e-6;
