/** Their vectors are precomputed, so these work before the model is downloaded. */
export const EXAMPLES = {
  pt: ["arrumei com fita adesiva e arame", "medo de ficar preso em lugar apertado", "bolinhas de gelo no telhado", "contaram o fim do filme", "triste"],
  en: ["running fingers through someone's hair", "deep sadness", "can't sleep at night", "word that reads the same backwards", "person who fixes pipes"],
} as const;

export const ALL_EXAMPLES: string[] = [...EXAMPLES.pt, ...EXAMPLES.en];
