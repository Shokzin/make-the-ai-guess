import type { Lang } from "./data.ts";

/** The round that plays by itself on the first visit, before the model is downloaded. */
export const DEMO: Record<Lang, { word: string; phrase: string }> = {
  pt: { word: "vacina", phrase: "picada no braço que protege contra a gripe" },
  en: { word: "mirror", phrase: "who is the fairest of them all on the wall" },
};

const FIND: Record<Lang, string[]> = {
  pt: ["medo de ficar preso em lugar apertado", "bolinhas de gelo no telhado", "contaram o fim do filme", "triste"],
  en: ["little balls of ice hitting the roof", "asking for a discount at the market", "he told me how the film ends", "feeling down all the time"],
};

/** "a", "a b", "a b c": the AI guesses again after every word of the demo. */
export const demoSteps = (lang: Lang): string[] => {
  const parts = DEMO[lang].phrase.split(" ");
  return parts.map((_, i) => parts.slice(0, i + 1).join(" "));
};

export const findExamples = (lang: Lang): string[] => FIND[lang];

/** Every phrase whose vector is precomputed, so it works without the model. */
export const precomputed = (lang: Lang): string[] => [...demoSteps(lang), ...FIND[lang]];
