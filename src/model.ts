import type { Entry, GameWord, Lang } from "./data.ts";

export interface ModelConfig {
  id: string;
  dtype: "q8";
  pooling: "mean" | "cls";
  /** Some models were trained with a prefix that says which side of the search the text is on. */
  queryPrefix: string;
  docPrefix: string;
}

export const MODELS = {
  minilm: {
    id: "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
    dtype: "q8",
    pooling: "mean",
    queryPrefix: "",
    docPrefix: "",
  },
  e5: {
    id: "Xenova/multilingual-e5-small",
    dtype: "q8",
    pooling: "mean",
    queryPrefix: "query: ",
    docPrefix: "passage: ",
  },
} as const satisfies Record<string, ModelConfig>;

export type ModelName = keyof typeof MODELS;
export type DocStyle = "def" | "word+def";

/** The setup that won in `npm run eval`. Used by the page and by `npm run index`. */
export const CHOSEN = { name: "minilm", model: MODELS.minilm, style: "word+def" } as const;

/** In the game the AI gets this many guesses. */
export const GUESSES = 3;

/** Below this similarity the page says it is not sure. `npm run eval` prints what it catches and what it costs. */
export const WEAK = 0.55;

export function docText(entry: Entry, style: DocStyle): string {
  return style === "def" ? entry.def : `${entry.word}: ${entry.def}`;
}

/** Written by `npm run index`, next to the vectors. */
export interface IndexMeta {
  model: string;
  dim: number;
  words: number;
  precomputed: string[];
  /** In the game the AI chooses among these words only. */
  pool: { word: string; bias: number }[];
  /** Only words the AI already guessed once, from a phrase that follows the rules: that phrase is the hint. */
  game: { word: string; forbidden: string[]; hint: string }[];
  dataHash: string;
}

/** Written by `npm run eval`. The page shows these numbers, so they can't drift from the measurement. */
export interface EvalSummary {
  questions: number;
  words: number;
  semanticTop1: number;
  semanticTop5: number;
  keywordTop1: number;
  keywordTop5: number;
}

/** Everything that changes the index goes in the hash (FNV-1a, 32 bits), so the tests can tell when it is stale. */
export function indexHash(lang: Lang, entries: Entry[], game: GameWord[], phrases: string[]): string {
  const source = JSON.stringify([lang, CHOSEN, entries, game, phrases]);
  let h = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) h = Math.imul(h ^ source.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}
