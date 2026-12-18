export const LANGS = ["pt", "en", "es"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

/** One dictionary entry. */
export interface Entry {
  word: string;
  cls: string;
  def: string;
}

/** One evaluation question: a description and the words we would accept as an answer. */
export interface EvalCase {
  group: string;
  query: string;
  accepted: string[];
}

/** A word of the game, the obvious words nobody may use, and phrases that should win. */
export interface GameWord {
  word: string;
  forbidden: string[];
  hints: string[];
}

function rows(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split("|").map((cell) => cell.trim()));
}

export const parseLines = (text: string): string[] => rows(text).map((cells) => cells.join("|"));

export function parseWords(text: string): Entry[] {
  return rows(text).map((cells) => {
    const [word, cls, def] = cells;
    if (cells.length !== 3 || !word || !cls || !def) {
      throw new Error(`Bad dictionary line: ${cells.join("|")}`);
    }
    return { word, cls, def };
  });
}

export function parseGame(text: string): GameWord[] {
  return rows(text).map((cells) => {
    const [word, forbidden, hints] = cells;
    if (cells.length !== 3 || !word || !forbidden || !hints) throw new Error(`Bad game line: ${cells.join("|")}`);
    return { word, forbidden: forbidden.split(",").map((w) => w.trim()), hints: hints.split(";").map((h) => h.trim()) };
  });
}

export function parseEval(text: string): EvalCase[] {
  return rows(text).map((cells) => {
    const [group, query, accepted] = cells;
    if (cells.length !== 3 || !group || !query || !accepted) {
      throw new Error(`Bad eval line: ${cells.join("|")}`);
    }
    return { group, query, accepted: accepted.split(",").map((w) => w.trim()) };
  });
}
