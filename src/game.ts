import { tokenize } from "./search.ts";

const split = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

/** Same word in another form: "chuva/chuvas", "procrastinar/procrastinador", "cork/corkscrew". */
function sameFamily(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && (long.startsWith(short) || (short.length >= 6 && long.startsWith(short.slice(0, 6))));
}

/** Returns the words of the phrase that break the rules: the answer itself or a forbidden word, in any form. */
export function brokenRules(phrase: string, answer: string, forbidden: string[]): string[] {
  const banned = [answer, ...forbidden].flatMap((w) => tokenize(w));
  return split(phrase).filter((w) => tokenize(w).some((t) => banned.some((b) => sameFamily(t, b))));
}

/** 0 = last place, 1 = first place. Logarithmic: going from 20th to 10th matters more than from 220th to 210th. */
export function heat(rank: number, total: number): number {
  if (total <= 1 || rank <= 1) return 1;
  return Math.max(0, 1 - Math.log(rank) / Math.log(total));
}
