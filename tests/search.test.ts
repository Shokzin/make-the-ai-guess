import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseEval, parseWords } from "../src/data.ts";
import { ALL_EXAMPLES } from "../src/examples.ts";
import meta from "../src/index-meta.json";
import { indexHash } from "../src/model.ts";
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

describe("data files", () => {
  const words = parseWords(read("data/words.txt"));
  const known = new Set(words.map((w) => w.word));

  test("no duplicated words", () => expect(known.size).toBe(words.length));

  test("every accepted answer exists in the dictionary", () => {
    for (const c of parseEval(read("data/eval.txt"))) {
      for (const a of c.accepted) expect(known, c.query).toContain(a);
    }
  });

  test("the vectors were built from the current words (if not: npm run index)", () => {
    const bytes = readFileSync(new URL("../public/index.bin", import.meta.url)).byteLength;
    expect(meta.dataHash).toBe(indexHash(words, ALL_EXAMPLES));
    expect(bytes).toBe((words.length + ALL_EXAMPLES.length) * meta.dim * 4);
  });

  test("a malformed line is reported, not silently skipped", () => {
    expect(() => parseWords("triste|adj.")).toThrow(/Bad dictionary line/);
  });
});
