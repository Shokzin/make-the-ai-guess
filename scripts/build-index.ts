// Turns every dictionary entry into a vector, once. The page only embeds what the visitor types.
import { writeFileSync } from "node:fs";
import { ALL_EXAMPLES } from "../src/examples.ts";
import { CHOSEN, docText, indexHash, type IndexMeta } from "../src/model.ts";
import { loadEmbedder, path, words } from "./shared.ts";

const { model, style } = CHOSEN;
const embed = await loadEmbedder(model);
const vectors = await embed([
  ...words.map((w) => model.docPrefix + docText(w, style)),
  ...ALL_EXAMPLES.map((q) => model.queryPrefix + q),
]);

const meta: IndexMeta = {
  model: model.id,
  style,
  dim: vectors.length / (words.length + ALL_EXAMPLES.length),
  words: words.length,
  examples: ALL_EXAMPLES,
  dataHash: indexHash(words, ALL_EXAMPLES),
};
writeFileSync(path("public/index.bin"), new Uint8Array(vectors.buffer));
writeFileSync(path("src/index-meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
console.log(`${meta.words} words + ${ALL_EXAMPLES.length} examples, ${meta.dim} numbers each, ${Math.round(vectors.byteLength / 1024)} KB`);
