import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { env, pipeline } from "@huggingface/transformers";
import { type Lang, parseEval, parseGame, parseLines, parseWords } from "../src/data.ts";
import type { ModelConfig } from "../src/model.ts";

export const path = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));

env.cacheDir = path(".cache");

export function loadData(lang: Lang) {
  const read = (name: string) => readFileSync(path(`data/${lang}/${name}.txt`), "utf8");
  return {
    words: parseWords(read("words")),
    cases: parseEval(read("eval")),
    game: parseGame(read("game")),
    offTopic: parseLines(read("off-topic")),
  };
}

/** Returns a function that turns texts into one flat array of normalised vectors. */
export async function loadEmbedder(model: ModelConfig) {
  const extract = await pipeline("feature-extraction", model.id, { dtype: model.dtype });
  return async (texts: string[]): Promise<Float32Array> => {
    const parts: Float32Array[] = [];
    // One at a time: with quantised models, padding inside a batch slightly changes the vectors.
    for (const text of texts) {
      const out = await extract(text, { pooling: model.pooling, normalize: true });
      parts.push(Float32Array.from(out.data as Float32Array));
    }
    const dim = parts[0]!.length;
    const flat = new Float32Array(parts.length * dim);
    parts.forEach((p, i) => flat.set(p, i * dim));
    return flat;
  };
}
