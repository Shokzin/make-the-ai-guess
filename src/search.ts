import type { Entry } from "./data.ts";

export interface Hit {
  /** Position of the entry in the dictionary. */
  index: number;
  score: number;
}

// ---------------------------------------------------------------- semantic

/**
 * Compares the query vector with every entry and returns the k closest.
 * Vectors are already normalised, so the dot product IS the cosine similarity.
 * A full scan of a few hundred vectors takes well under a millisecond:
 * a vector database would only add weight here.
 */
export function semanticSearch(query: Float32Array, index: Float32Array, k: number): Hit[] {
  const dim = query.length;
  if (dim === 0 || index.length % dim !== 0) {
    throw new Error(`Index size ${index.length} does not fit vectors of ${dim} numbers`);
  }
  const hits: Hit[] = [];
  for (let i = 0; i < index.length / dim; i++) {
    let dot = 0;
    for (let d = 0; d < dim; d++) dot += query[d]! * index[i * dim + d]!;
    hits.push({ index: i, score: dot });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, k);
}

// ----------------------------------------------------------------- keyword

const STOPWORDS = new Set(
  ("a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela para pra com sem e ou " +
    "que quem se ao aos eu me meu minha ele ela seu sua isso isto esse essa este esta foi ser está " +
    "the of and to in is an on at it its are was be or by for from with without who whom that this these those " +
    "he she his her him they them their you your my we i so than then " +
    "el la los las lo un unos unas una del al con por su sus se quien cuando es son mi tu y muy más mas")
    .split(" "),
);

/** Lowercase, no accents, no stopwords, and a light cut of plural/gender endings. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => (t.length > 4 ? t.replace(/(s|es)$/, "").replace(/[ao]$/, "") : t));
}

/** Classic BM25: the fair opponent. It only sees matching words, never meaning. */
export class KeywordIndex {
  private docs: string[][];
  private docFreq = new Map<string, number>();
  private avgLength: number;

  constructor(entries: Entry[]) {
    this.docs = entries.map((e) => tokenize(`${e.word} ${e.def}`));
    for (const doc of this.docs) {
      for (const term of new Set(doc)) this.docFreq.set(term, (this.docFreq.get(term) ?? 0) + 1);
    }
    this.avgLength = this.docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, this.docs.length);
  }

  search(query: string, k: number): Hit[] {
    const k1 = 1.2;
    const b = 0.75;
    const terms = new Set(tokenize(query));
    const hits: Hit[] = [];
    this.docs.forEach((doc, index) => {
      let score = 0;
      for (const term of terms) {
        const tf = doc.filter((t) => t === term).length;
        if (!tf) continue;
        const df = this.docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (this.docs.length - df + 0.5) / (df + 0.5));
        score += (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / this.avgLength));
      }
      if (score > 0) hits.push({ index, score });
    });
    return hits.sort((x, y) => y.score - x.score).slice(0, k);
  }
}

// ------------------------------------------------------------------ hybrid

/** Reciprocal Rank Fusion: joins rankings using positions only, so the scales don't matter. */
export function fuse(rankings: Hit[][], k: number, constant = 60): Hit[] {
  const scores = new Map<number, number>();
  for (const ranking of rankings) {
    ranking.forEach((hit, rank) => {
      scores.set(hit.index, (scores.get(hit.index) ?? 0) + 1 / (constant + rank + 1));
    });
  }
  return [...scores]
    .map(([index, score]) => ({ index, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
