import { type Hit, semanticSearch, tokenize } from "./search.ts";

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

/** How much of the bias to remove. Measured: 0.5 halves the repeated guesses in Portuguese and costs no accuracy. */
const BIAS_WEIGHT = 0.5;

/**
 * Some words sit close to almost any phrase, so the AI kept guessing them ("gambiarra" was a wrong guess
 * for 27% of the Portuguese phrases). Each word has its average similarity with ordinary phrases (its bias),
 * and part of it is taken away before ranking.
 */
export function gameRanking(query: Float32Array, index: Float32Array, pool: Map<number, number>): Hit[] {
  return semanticSearch(query, index, index.length / query.length)
    .filter((h) => pool.has(h.index))
    .map((h) => ({ index: h.index, score: h.score - BIAS_WEIGHT * pool.get(h.index)! }))
    .sort((a, b) => b.score - a.score);
}

/** In each game the AI chooses among this many words, drawn at random. */
export const TABLE_SIZE = 50;

/**
 * The words the AI may say in one game: the answers plus others drawn at random. Choosing among all of them
 * made it lose too often, and this way its guesses change from game to game. A card that can be won among all
 * the words can be won here too: taking rivals away never makes a word rank worse.
 */
export function dealTable(answers: number[], pool: Map<number, number>, random: () => number = Math.random): Map<number, number> {
  const others = shuffle([...pool.keys()].filter((i) => !answers.includes(i)), random);
  const chosen = [...answers, ...others].slice(0, Math.max(answers.length, TABLE_SIZE));
  return new Map(chosen.map((i) => [i, pool.get(i)!]));
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Average similarity of each word of the game with phrases that have nothing to do with it in particular. */
export function measureBias(phrases: Float32Array[], index: Float32Array, pool: number[]): Map<number, number> {
  const sums = new Map(pool.map((i) => [i, 0]));
  for (const phrase of phrases) {
    for (const h of semanticSearch(phrase, index, index.length / phrase.length)) {
      if (sums.has(h.index)) sums.set(h.index, sums.get(h.index)! + h.score / phrases.length);
    }
  }
  return sums;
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
