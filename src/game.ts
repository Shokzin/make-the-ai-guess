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

// ------------------------------------------------------------------- score

export const CARDS_PER_GAME = 5;
export const MAX_POINTS = 100;

/** What happened with one card. */
export interface CardResult {
  word: string;
  /** What the player wrote, or undefined if the card was skipped. */
  phrase?: string;
  hinted: boolean;
  points: number;
}

/** Up to 3 words: 100 points. Each extra word costs 8, never going under 20. Seeing the hint halves it. */
export function cardPoints(words: number, hinted: boolean): number {
  const full = Math.max(20, MAX_POINTS - 8 * Math.max(0, words - 3));
  return hinted ? full / 2 : full;
}

export type Outcome = "won" | "hinted" | "skipped";
export const outcome = (r: CardResult): Outcome => (r.phrase === undefined ? "skipped" : r.hinted ? "hinted" : "won");
export const total = (results: CardResult[]): number => results.reduce((sum, r) => sum + r.points, 0);

/** One square per card, to paste in a chat. The words stay out of it, so it spoils nothing. */
export function squares(results: CardResult[]): string {
  const icon: Record<Outcome, string> = { won: "\u{1F7E9}", hinted: "\u{1F7E8}", skipped: "\u2B1B" };
  return results.map((r) => icon[outcome(r)]).join("");
}
