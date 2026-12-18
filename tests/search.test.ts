import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { LANGS, parseEval, parseGame, parseWords } from "../src/data.ts";
import { DEMO, precomputed } from "../src/examples.ts";
import { brokenRules, type CardResult, cardPoints, heat, squares, total } from "../src/game.ts";
import { indexHash, type IndexMeta } from "../src/model.ts";
import { fuse, KeywordIndex, semanticSearch, tokenize } from "../src/search.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("semanticSearch", () => {
  const index = new Float32Array([1, 0, /**/ 0, 1, /**/ 0.6, 0.8]);

  test("returns the closest vectors first", () => {
    const hits = semanticSearch(new Float32Array([1, 0]), index, 2);
    expect(hits.map((h) => h.index)).toEqual([0, 2]);
    expect(hits[1]!.score).toBeCloseTo(0.6);
  });

  test("refuses an index made with another vector size", () => {
    expect(() => semanticSearch(new Float32Array(4), index, 2)).toThrow(/does not fit/);
  });
});

describe("keyword search", () => {
  const index = new KeywordIndex([
    { word: "melancolia", cls: "s.f.", def: "tristeza profunda" },
    { word: "garoa", cls: "s.f.", def: "chuva fina e contínua" },
    { word: "enchente", cls: "s.f.", def: "água que alaga a cidade depois da chuva" },
  ]);

  test("ignores accents, case, stopwords and plurals", () => {
    expect(tokenize("As CHUVAS contínuas")).toEqual(tokenize("chuva contínua"));
    expect(tokenize("o que de")).toEqual([]);
  });

  test("ranks the entry that matches more words first", () => {
    expect(index.search("chuva fina", 5).map((h) => h.index)).toEqual([1, 2]);
  });

  test("finds nothing when no word matches: that is the point of this project", () => {
    expect(index.search("desânimo", 5)).toEqual([]);
  });
});

describe("fuse", () => {
  test("an entry that appears in both rankings beats one that leads only one", () => {
    const a = [{ index: 1, score: 9 }, { index: 2, score: 8 }];
    const b = [{ index: 3, score: 0.9 }, { index: 2, score: 0.8 }];
    expect(fuse([a, b], 3)[0]!.index).toBe(2);
  });
});

describe("game rules", () => {
  const forbidden = ["beber", "festa", "cabeça"];

  test("blocks the answer and the forbidden words, in other forms and without accents", () => {
    expect(brokenRules("fiquei de ressaca", "ressaca", forbidden)).toEqual(["ressaca"]);
    expect(brokenRules("depois das FESTAS, a cabeca", "ressaca", forbidden)).toEqual(["FESTAS", "cabeca"]);
    expect(brokenRules("procrastinador", "procrastinar", [])).toEqual(["procrastinador"]);
    expect(brokenRules("the cork is stuck", "corkscrew", [])).toEqual(["cork"]);
  });

  test("does not block innocent words that only look similar", () => {
    expect(brokenRules("primeiro emprego", "estagiário", ["empresa"])).toEqual([]);
    expect(brokenRules("acordei mal por causa da cerveja", "ressaca", forbidden)).toEqual([]);
  });

  test("heat goes from 0 in last place to 1 in first", () => {
    expect(heat(1, 54)).toBe(1);
    expect(heat(54, 54)).toBeCloseTo(0);
    expect(heat(5, 54)).toBeGreaterThan(heat(20, 54));
  });
});

describe("score", () => {
  test("fewer words are worth more, with a floor", () => {
    expect([1, 3, 4, 8, 13, 40].map((n) => cardPoints(n, false))).toEqual([100, 100, 92, 60, 20, 20]);
  });

  test("the hint halves the card, so copying it never beats a decent try", () => {
    expect(cardPoints(3, true)).toBe(50);
    expect(cardPoints(3, true)).toBeLessThan(cardPoints(9, false));
  });

  test("the shared result shows how each card went and gives no word away", () => {
    const results: CardResult[] = [
      { word: "greve", phrase: "motoristas param", hinted: false, points: 100 },
      { word: "vacina", phrase: "picada", hinted: true, points: 50 },
      { word: "vulcão", hinted: false, points: 0 },
    ];
    expect(squares(results)).toBe("🟩🟨⬛");
    expect(total(results)).toBe(150);
  });
});

describe.each(LANGS)("data files: %s", (lang) => {
  const words = parseWords(read(`data/${lang}/words.txt`));
  const game = parseGame(read(`data/${lang}/game.txt`));
  const meta: IndexMeta = JSON.parse(read(`src/generated/${lang}-index.json`));
  const known = new Set(words.map((w) => w.word));

  test("no duplicated words", () => expect(known.size).toBe(words.length));

  test("every accepted answer and every game word exists in the dictionary", () => {
    for (const c of parseEval(read(`data/${lang}/eval.txt`))) {
      for (const a of c.accepted) expect(known, c.query).toContain(a);
    }
    for (const g of game) expect(known).toContain(g.word);
  });

  test("the index was built from the current data (if not: npm run index)", () => {
    const bytes = readFileSync(new URL(`../public/${lang}.bin`, import.meta.url)).byteLength;
    expect(meta.dataHash).toBe(indexHash(lang, words, game, precomputed(lang)));
    expect(bytes).toBe((words.length + meta.precomputed.length) * meta.dim * 4);
  });

  test("every round can be won: its hint follows the rules", () => {
    expect(meta.game.length).toBeGreaterThan(30);
    for (const g of meta.game) expect(brokenRules(g.hint, g.word, g.forbidden), g.word).toEqual([]);
    expect(meta.game.map((g) => g.word)).toContain(DEMO[lang].word);
  });
});

test("a malformed line is reported, not silently skipped", () => {
  expect(() => parseWords("triste|adj.")).toThrow(/Bad dictionary line/);
  expect(() => parseGame("triste|feliz")).toThrow(/Bad game line/);
});
