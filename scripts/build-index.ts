// Turns every dictionary entry into a vector, once. The page only embeds what the visitor types.
// Also checks the game: a word only enters if the AI guesses it from a phrase that follows the rules.
import { writeFileSync } from "node:fs";
import { LANGS } from "../src/data.ts";
import { precomputed } from "../src/examples.ts";
import { brokenRules } from "../src/game.ts";
import { CHOSEN, docText, GUESSES, indexHash, type IndexMeta } from "../src/model.ts";
import { semanticSearch } from "../src/search.ts";
import { loadData, loadEmbedder, path } from "./shared.ts";

const { model, style } = CHOSEN;
const embed = await loadEmbedder(model);

for (const lang of LANGS) {
  const { words, game: candidates } = loadData(lang);
  const phrases = precomputed(lang);
  const vectors = await embed([
    ...words.map((w) => model.docPrefix + docText(w, style)),
    ...phrases.map((q) => model.queryPrefix + q),
  ]);
  const dim = vectors.length / (words.length + phrases.length);
  const index = vectors.subarray(0, words.length * dim);

  const game: IndexMeta["game"] = [];
  const lost: string[] = [];
  const pool = new Set(candidates.map((c) => words.findIndex((w) => w.word === c.word)));
  for (const g of candidates) {
    const answer = words.findIndex((w) => w.word === g.word);
    if (answer < 0) throw new Error(`"${g.word}" is in game.txt but not in words.txt`);
    let best = { phrase: "", rank: Infinity };
    for (const phrase of g.hints) {
      const broken = brokenRules(phrase, g.word, g.forbidden);
      if (broken.length) throw new Error(`Hint "${phrase}" uses a forbidden word: ${broken.join(", ")}`);
      const ranking = semanticSearch(await embed([model.queryPrefix + phrase]), index, words.length);
      const rank = ranking.filter((h) => pool.has(h.index)).findIndex((h) => h.index === answer) + 1;
      if (rank < best.rank) best = { phrase, rank };
    }
    if (best.rank <= GUESSES) game.push({ word: g.word, forbidden: g.forbidden, hint: best.phrase });
    else lost.push(g.word);
  }

  const meta: IndexMeta = {
    model: model.id,
    dim,
    words: words.length,
    precomputed: phrases,
    pool: candidates.map((c) => c.word),
    game,
    dataHash: indexHash(lang, words, candidates, phrases),
  };
  writeFileSync(path(`public/${lang}.bin`), new Uint8Array(vectors.buffer));
  writeFileSync(path(`src/generated/${lang}-index.json`), `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`${lang}: ${words.length} words, ${Math.round(vectors.byteLength / 1024)} KB, ${game.length} words in the game`);
  if (lost.length) console.log(`  left out, the AI never guessed them: ${lost.join(", ")}`);
}
