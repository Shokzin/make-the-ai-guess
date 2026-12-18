import type { Lang } from "./data.ts";

export interface Demo {
  word: string;
  phrase: string;
}

/**
 * Rounds that play by themselves before the model is downloaded, a different one on each visit.
 * Chosen for the suspense: the AI is lost until the last word.
 */
export const DEMOS: Record<Lang, Demo[]> = {
  pt: [
    { word: "vacina", phrase: "picada no braço que protege contra a gripe" },
    { word: "greve", phrase: "os ônibus não saem porque os motoristas protestam" },
    { word: "saca-rolhas", phrase: "preciso disso para tomar um tinto no jantar" },
    { word: "mergulhar", phrase: "pulou de ponta na piscina" },
    { word: "cicatriz", phrase: "sinal que sobrou do corte da cirurgia" },
  ],
  en: [
    { word: "strike", phrase: "no trains today because the drivers are protesting" },
    { word: "fog", phrase: "everything is white, drive slowly" },
    { word: "vaccine", phrase: "a jab in the arm against the flu" },
    { word: "epidemic", phrase: "half the town has dengue" },
    { word: "plagiarise", phrase: "ctrl c ctrl v from Wikipedia" },
  ],
  es: [
    { word: "vacuna", phrase: "un pinchazo en el brazo contra la gripe" },
    { word: "gravedad", phrase: "lo que hizo que la manzana golpeara a Newton" },
    { word: "juez", phrase: "lleva toga y dicta sentencia" },
    { word: "huelga", phrase: "hoy no hay trenes porque los maquinistas protestan" },
    { word: "alergia", phrase: "comí gambas y se me hinchó la cara" },
  ],
};

const FIND: Record<Lang, string[]> = {
  pt: ["medo de ficar preso em lugar apertado", "bolinhas de gelo no telhado", "contaram o fim do filme", "triste"],
  en: ["little balls of ice hitting the roof", "asking for a discount at the market", "he told me how the film ends", "feeling down all the time"],
  es: ["hablar al oído para que nadie oiga", "bolitas de hielo golpeando el tejado", "me contó cómo acaba la película", "triste todo el tiempo"],
};

/** "a", "a b", "a b c": the AI guesses again after every word of the demo. */
export const demoSteps = ({ phrase }: Demo): string[] => {
  const parts = phrase.split(" ");
  return parts.map((_, i) => parts.slice(0, i + 1).join(" "));
};

export const findExamples = (lang: Lang): string[] => FIND[lang];

/** Every phrase whose vector is precomputed, so it works without the model. */
export const precomputed = (lang: Lang): string[] => [
  ...new Set([...DEMOS[lang].flatMap(demoSteps), ...FIND[lang]]),
];
