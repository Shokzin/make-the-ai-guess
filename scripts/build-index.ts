// Turns every dictionary entry into a vector, once. The page only embeds what the visitor types.
//   npm run index          every language
//   npm run index -- es    just one
// Also checks the game: a word only enters if the AI guesses it from a phrase that follows the rules.
import { writeFileSync } from "node:fs";
import { LANGS } from "../src/data.ts";
import { precomputed } from "../src/examples.ts";
import { brokenRules, dealTable, gameRanking, measureBias, TABLE_SIZE } from "../src/game.ts";
import { CHOSEN, docText, GUESSES, indexHash, type IndexMeta } from "../src/model.ts";
import { loadData, loadEmbedder, path } from "./shared.ts";

/** Games simulated per phrase, always with the same draw, so the number below does not change by luck. */
const DEALS = 200;
let seed = 42;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const { model, style } = CHOSEN;
const embed = await loadEmbedder(model);

const only = process.argv.slice(2);
for (const lang of LANGS.filter((l) => !only.length || only.includes(l))) {
  const { words, cases, offTopic, game: candidates } = loadData(lang);
  const phrases = precomputed(lang);
  const vectors = await embed([
    ...words.map((w) => model.docPrefix + docText(w, style)),
    ...phrases.map((q) => model.queryPrefix + q),
  ]);
  const dim = vectors.length / (words.length + phrases.length);
  const index = vectors.subarray(0, words.length * dim);

  const game: IndexMeta["game"] = [];
  const lost: string[] = [];
  const problems: string[] = [];
  let tried = 0;
  let won = 0;
  const neutral = [...cases.map((c) => c.query), ...offTopic];
  const neutralVectors = await embed(neutral.map((q) => model.queryPrefix + q));
  const pool = measureBias(
    neutral.map((_, i) => neutralVectors.subarray(i * dim, (i + 1) * dim)),
    index,
    candidates.map((c) => words.findIndex((w) => w.word === c.word)),
  );
  for (const g of candidates) {
    const answer = words.findIndex((w) => w.word === g.word);
    if (answer < 0) throw new Error(`"${g.word}" is in game.txt but not in words.txt`);
    let best = { phrase: "", rank: Infinity };
    for (const phrase of g.hints) {
      const broken = brokenRules(phrase, g.word, g.forbidden);
      if (broken.length) {
        problems.push(`${g.word}: "${phrase}" uses a forbidden word (${broken.join(", ")})`);
        continue;
      }
      const ranking = gameRanking(await embed([model.queryPrefix + phrase]), index, pool);
      const rank = ranking.findIndex((h) => h.index === answer) + 1;
      for (let i = 0; i < DEALS; i++) {
        const table = dealTable([answer], pool, random);
        tried++;
        if (ranking.filter((h) => table.has(h.index)).findIndex((h) => h.index === answer) < GUESSES) won++;
      }
      if (rank < best.rank) best = { phrase, rank };
    }
    if (best.rank <= GUESSES) game.push({ word: g.word, forbidden: g.forbidden, hint: best.phrase });
    else lost.push(g.word);
  }

  if (problems.length) throw new Error(`Fix data/${lang}/game.txt:\n${problems.join("\n")}`);

  const meta: IndexMeta = {
    model: model.id,
    dim,
    words: words.length,
    precomputed: phrases,
    pool: [...pool].map(([i, bias]) => ({ word: words[i]!.word, bias: Number(bias.toFixed(4)) })),
    game,
    dataHash: indexHash(lang, words, candidates, phrases),
  };
  writeFileSync(path(`public/${lang}.bin`), new Uint8Array(vectors.buffer));
  writeFileSync(path(`src/generated/${lang}-index.json`), `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`${lang}: ${words.length} words, ${Math.round(vectors.byteLength / 1024)} KB, ${game.length} of ${candidates.length} cards in the game`);
  console.log(`  ${Math.round((100 * won) / tried)}% of the sample phrases win when the AI chooses among ${TABLE_SIZE} words`);
  if (lost.length) console.log(`  left out, the AI never guessed them: ${lost.join(", ")}`);
}
