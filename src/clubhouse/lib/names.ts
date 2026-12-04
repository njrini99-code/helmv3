/**
 * One way to shorten a person's name (CONS-17). A first name is the first word ("Mary Ann Lee" is "Mary"; compound
 * first names wait on the owner); a short name is the first word and the last word's initial ("Theo M."), and a single
 * name stays as it is. Initials are lib/format's.
 */
export { initials } from './format';

export function firstName(full: string): string {
  const t = full.trim();
  return t.split(/\s+/)[0] || t;
}

export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.length < 2 ? full.trim() : `${parts[0]} ${parts[parts.length - 1]!.charAt(0)}.`;
}

/**
 * Names for a row of chips that must tell people apart: each person's first name, the short name ("Jake M.") where two first
 * names are the same, and the full name where even the short names are. Same order as `fulls`.
 */
export function chipNames(fulls: readonly string[]): string[] {
  const count = (xs: string[]) => xs.reduce((m, x) => m.set(x.toLowerCase(), (m.get(x.toLowerCase()) ?? 0) + 1), new Map<string, number>());
  const firsts = fulls.map(firstName);
  const firstCount = count(firsts);
  const shorts = fulls.map(shortName);
  const shortCount = count(shorts);
  return fulls.map((full, i) => {
    if ((firstCount.get(firsts[i]!.toLowerCase()) ?? 0) < 2) return firsts[i]!;
    if ((shortCount.get(shorts[i]!.toLowerCase()) ?? 0) < 2) return shorts[i]!;
    return full.trim();
  });
}
