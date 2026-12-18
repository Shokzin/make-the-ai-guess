import type { Entry } from "./data.ts";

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

export function docText(entry: Entry, style: DocStyle): string {
  return style === "def" ? entry.def : `${entry.word}: ${entry.def}`;
}

/** The setup that won in `npm run eval`. Used by the page and by `npm run index`. */
export const CHOSEN = { model: MODELS.minilm, style: "word+def" } as const;

/** Written next to the vectors, so a stale index is caught by the tests. */
export interface IndexMeta {
  model: string;
  style: DocStyle;
  dim: number;
  words: number;
  examples: string[];
  dataHash: string;
}

/** Everything that changes the vectors goes in the hash (FNV-1a, 32 bits). */
export function indexHash(entries: Entry[], examples: string[]): string {
  const source = JSON.stringify([CHOSEN, entries, examples]);
  let h = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) h = Math.imul(h ^ source.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}
