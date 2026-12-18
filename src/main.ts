import "@fontsource-variable/literata";
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import enWords from "../data/en/words.txt?raw";
import esWords from "../data/es/words.txt?raw";
import ptWords from "../data/pt/words.txt?raw";
import { type Entry, isLang, type Lang, parseWords } from "./data.ts";
import { Embedder } from "./embedder.ts";
import { type Demo, DEMOS, demoSteps, findExamples } from "./examples.ts";
import { brokenRules, type CardResult, cardPoints, CARDS_PER_GAME, dealTable, gameRanking, heat, MAX_POINTS, outcome, shuffle, squares, total } from "./game.ts";
import enEval from "./generated/en-eval.json";
import enIndex from "./generated/en-index.json";
import esEval from "./generated/es-eval.json";
import esIndex from "./generated/es-index.json";
import ptEval from "./generated/pt-eval.json";
import ptIndex from "./generated/pt-index.json";
import { TEXTS } from "./i18n.ts";
import { type EvalSummary, GUESSES, type IndexMeta, WEAK } from "./model.ts";
import { type Hit, KeywordIndex, semanticSearch } from "./search.ts";
import { isTheme, nextTheme, type Theme } from "./themes.ts";

// -------------------------------------------------------------------- data

interface Dictionary {
  entries: Entry[];
  keyword: KeywordIndex;
  meta: IndexMeta;
  results: EvalSummary;
  /** Positions of the words that take part in the game. */
  pool: Map<number, number>;
  vectors: Promise<Float32Array>;
}

const SOURCES: Record<Lang, { words: string; meta: IndexMeta; results: EvalSummary }> = {
  pt: { words: ptWords, meta: ptIndex, results: ptEval },
  en: { words: enWords, meta: enIndex, results: enEval },
  es: { words: esWords, meta: esIndex, results: esEval },
};

const ai = new Embedder();

function loadDictionary(lang: Lang): Dictionary {
  const { words, meta, results } = SOURCES[lang];
  const entries = parseWords(words);
  const vectors = fetch(`${import.meta.env.BASE_URL}${lang}.bin`).then(async (res) => {
    if (!res.ok) throw new Error(`${lang}.bin: HTTP ${res.status}`);
    const all = new Float32Array(await res.arrayBuffer());
    meta.precomputed.forEach((text, i) => {
      const start = (meta.words + i) * meta.dim;
      ai.preload(text, all.subarray(start, start + meta.dim));
    });
    return all.subarray(0, meta.words * meta.dim);
  });
  return {
    entries,
    keyword: new KeywordIndex(entries),
    meta,
    results,
    pool: new Map(meta.pool.map((p) => [entries.findIndex((e) => e.word === p.word), p.bias])),
    vectors,
  };
}

const loaded: Partial<Record<Lang, Dictionary>> = {};
const dictionary = (): Dictionary => (loaded[lang] ??= loadDictionary(lang));

// ------------------------------------------------------------------- state

type Mode = "play" | "find";
interface Round {
  word: string;
  forbidden: string[];
  hint: string;
  /** The first round plays by itself, with vectors computed in advance. */
  demo: boolean;
  won: boolean;
  hinted: boolean;
}

const saved = localStorage.getItem("lang");
const browserLang = navigator.language.slice(0, 2).toLowerCase();
let lang: Lang = isLang(saved) ? saved : isLang(browserLang) ? browserLang : "en";
let mode: Mode = "play";
let round: Round;
/** Cards still to come in this game. */
let hand: Round[] = [];
/** The words the AI may say in this game, with their bias. */
let table = new Map<number, number>();
let demo: Demo;
/** Cards already played in this game. Undefined: no game going on. */
let game: CardResult[] | undefined;
let finished = false;
let timer = 0;
/** Changes whenever the screen changes, so late answers and the demo know they are no longer wanted. */
let turn = 0;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLTextAreaElement>("q");
const t = () => TEXTS[lang];
const positionOf = (word: string) => dictionary().entries.findIndex((e) => e.word === word);
const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

// ------------------------------------------------------------------ colours

const storedTheme = localStorage.getItem("theme");
let theme: Theme = isTheme(storedTheme) ? storedTheme : "night";

function drawTheme() {
  document.documentElement.dataset.theme = theme;
  const background = getComputedStyle(document.documentElement).getPropertyValue("--table").trim();
  document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content = background;
  const label = t().themeButton(t().themes[theme], t().themes[nextTheme(theme)]);
  $("theme").setAttribute("aria-label", label);
  $("theme").title = label;
}

// ----------------------------------------------------------------- drawing

const show = (id: string, visible: boolean) => ($(id).hidden = !visible);

/** Words already on screen slide to their new place; new ones rise in. */
function drawGuesses(hits: Hit[], answer = -1) {
  const list = $("guesses");
  const { entries } = dictionary();
  const before = new Map([...list.children].map((li) => [(li as HTMLElement).dataset.index, li]));
  const tops = new Map([...before].map(([key, li]) => [key, li.getBoundingClientRect().top]));
  const items = hits.map((hit) => {
    const key = String(hit.index);
    const entry = entries[hit.index]!;
    let li = before.get(key) as HTMLLIElement | undefined;
    if (!li) {
      li = document.createElement("li");
      li.dataset.index = key;
      const word = document.createElement("strong");
      word.textContent = entry.word;
      const bar = document.createElement("span");
      bar.className = "bar";
      li.append(word, bar);
      if (mode === "find") {
        const def = document.createElement("p");
        def.textContent = entry.def;
        li.append(def);
      }
    }
    li.classList.toggle("right", hit.index === answer);
    li.style.setProperty("--score", String(Math.max(0, Math.min(1, hit.score))));
    return li;
  });
  list.replaceChildren(...items);
  for (const li of items) {
    const old = tops.get(li.dataset.index);
    const now = li.getBoundingClientRect().top;
    if (old === undefined) {
      li.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
    } else if (old !== now) {
      li.animate([{ transform: `translateY(${old - now}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
}

function drawHeat(rank: number | undefined) {
  const { size } = table;
  const value = rank === undefined ? 0 : heat(rank, size);
  $("heat").style.setProperty("--heat", String(value));
  $("heat").classList.toggle("idle", rank === undefined);
  $("rank").textContent = rank === undefined ? t().noGuess : t().rank(rank, size);
}

function drawModel() {
  const playing = mode === "play" && !round.demo;
  const busy = ai.state === "loading" || ai.state === "starting";
  const waiting = playing || (mode === "find" && ai.state !== "off");
  const text =
    ai.state === "failed" ? t().failed
    : !waiting ? (ai.state === "ready" ? "" : t().startNote)
    : ai.state === "loading" ? t().loading
    : ai.state === "starting" ? t().starting
    : "";
  // Written only when it changes, so screen readers don't repeat it at every percent.
  if ($("status").textContent !== text) $("status").textContent = text;
  show("percent", waiting && ai.state === "loading");
  $("percent").textContent = `${ai.percent}%`;
  const bar = $<HTMLProgressElement>("bar");
  bar.hidden = !(waiting && busy);
  if (ai.state === "starting") bar.removeAttribute("value");
  else bar.value = ai.percent;
  show("retry", ai.state === "failed");
}

function drawRound() {
  $("word").textContent = round.word;
  // Long words shrink to fit the card.
  $("word").style.setProperty("--letters", String(Math.max(8, ...round.word.split(/[\s-]/).map((w) => w.length))));
  $("forbidden").replaceChildren(
    ...round.forbidden.map((w) => Object.assign(document.createElement("li"), { textContent: w })),
  );
  show("demo-tag", round.demo);
  drawButtons();
}

function drawButtons() {
  const play = mode === "play";
  show("start", play && round.demo);
  show("next", play && !round.demo && round.won);
  $("next").textContent = game && game.length >= CARDS_PER_GAME ? t().finish : t().next;
  show("hint", play && !round.demo && !round.won);
  show("skip", play && !round.demo && !round.won);
  show("scoring", play && !round.demo && !game?.length);
  drawProgress();
  input.readOnly = play && (round.demo || round.won);
  document.body.classList.toggle("playing", play && !round.demo);
}

function drawProgress() {
  show("progress", mode === "play" && !round.demo);
  const played = game ?? [];
  const number = Math.min(CARDS_PER_GAME, played.length + (round.won ? 0 : 1));
  $("card-number").textContent = t().card(number, CARDS_PER_GAME);
  $("points").textContent = t().points(total(played));
  $("steps").replaceChildren(
    ...Array.from({ length: CARDS_PER_GAME }, (_, i) => {
      const li = document.createElement("li");
      li.className = played[i] ? outcome(played[i]) : i === number - 1 ? "now" : "";
      return li;
    }),
  );
}

function drawTexts() {
  document.documentElement.lang = lang === "pt" ? "pt-BR" : lang;
  document.title = t().title;
  document.querySelector<HTMLMetaElement>("meta[name=description]")!.content = t().description;
  for (const el of document.querySelectorAll<HTMLElement>("[data-t]")) el.textContent = t()[el.dataset.t as "title"];
  $("modes").setAttribute("aria-label", t().modes);
  $("langs").setAttribute("aria-label", t().languages);
  for (const b of document.querySelectorAll<HTMLButtonElement>("#langs button")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  for (const b of document.querySelectorAll<HTMLButtonElement>("#modes button")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  drawTheme();
  const play = mode === "play";
  document.body.dataset.mode = mode;
  $("headline").textContent = play ? t().playHeadline : t().findHeadline;
  $("intro").textContent = play ? t().playIntro : t().findIntro;
  $("label").textContent = play ? t().playLabel : t().findLabel;
  input.placeholder = play ? t().playPlaceholder : t().findPlaceholder;
  $("guess-title").textContent = play ? t().guesses : t().results;
  const { results } = dictionary();
  $("weak").textContent = t().weak(results.words);
  $("numbers").textContent = t().numbers(results.questions, results.words);
  for (const [id, share] of [["share-ai", results.semanticTop5], ["share-common", results.keywordTop5]] as const) {
    $(id).textContent = `${Math.round(share * 100)}%`;
    $(id).style.setProperty("--v", String(share));
  }
}

function clearAnswer() {
  $("guesses").replaceChildren();
  $("broken").textContent = "";
  $("hint-text").textContent = "";
  for (const id of ["weak", "won"]) show(id, false);
  show("heat", mode === "play");
  if (mode === "play") drawHeat(undefined);
}

// --------------------------------------------------------------- searching

async function vectorFor(text: string): Promise<{ vector: Float32Array; all: Float32Array } | undefined> {
  const asked = turn;
  const dict = dictionary();
  const all = await dict.vectors; // also preloads the examples
  const vector = await ai.embed(text);
  // Discarded if the screen changed or the visitor kept typing meanwhile.
  if (asked !== turn || input.value.trim() !== text) return undefined;
  return { vector, all };
}

async function guess(text: string) {
  if (round.won) return;
  const broken = brokenRules(text, round.word, round.forbidden);
  $("broken").textContent = broken.length ? t().broken([...new Set(broken)].join(", ")) : "";
  if (!text || broken.length) {
    drawGuesses([]);
    drawHeat(undefined);
    return;
  }
  const found = await vectorFor(text);
  if (!found) return;
  const dict = dictionary();
  const inGame = gameRanking(found.vector, found.all, table);
  const answer = positionOf(round.word);
  const rank = inGame.findIndex((h) => h.index === answer) + 1;
  drawGuesses(inGame.slice(0, GUESSES), answer);
  drawHeat(rank);
  if (rank <= GUESSES && (!round.demo || text === demo.phrase)) win(text);
}

function win(text: string) {
  clearTimeout(timer);
  round.won = true;
  $("gained").textContent = "";
  if (!round.demo && game) {
    const points = cardPoints(countWords(text), round.hinted);
    game.push({ word: round.word, phrase: text, hinted: round.hinted, points });
    $("gained").textContent = t().gained(points);
  }
  $("won-text").textContent = t().won(countWords(text));
  const common = dictionary().keyword.search(text, 1)[0];
  const commonWord = common && dictionary().entries[common.index]!.word;
  $("common").textContent = !commonWord ? t().common.none : commonWord === round.word ? t().common.first : t().common.other(commonWord);
  $("hint-text").textContent = "";
  show("won", true);
  show("heat", false);
  drawButtons();
  if (!round.demo) $("next").focus({ preventScroll: true });
}

async function find(text: string) {
  if (!text) return clearAnswer();
  const found = await vectorFor(text);
  if (!found) return;
  const closest = semanticSearch(found.vector, found.all, 5);
  show("weak", closest[0]!.score < WEAK);
  drawGuesses(closest);
}

const search = () => void (mode === "play" ? guess(input.value.trim()) : find(input.value.trim()));

// ------------------------------------------------------------------ rounds

const seenKey = () => `seen-${lang}`;
function seenWords(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(seenKey()) ?? "[]");
    return Array.isArray(list) ? list.filter((w) => typeof w === "string") : [];
  } catch {
    return [];
  }
}
const markSeen = (word: string) => localStorage.setItem(seenKey(), JSON.stringify([...new Set([...seenWords(), word])]));

/** Five cards the player has not seen yet, even after closing the page. Starts over when they run out. */
function drawHand(): Round[] {
  const cards = dictionary().meta.game;
  const seen = new Set(seenWords());
  let fresh = cards.filter((g) => !seen.has(g.word));
  if (fresh.length < CARDS_PER_GAME) {
    localStorage.removeItem(seenKey());
    fresh = cards;
  }
  return shuffle(fresh)
    .slice(0, CARDS_PER_GAME)
    .map((g) => ({ ...g, demo: false, won: false, hinted: false }));
}

function newGame() {
  hand = drawHand();
  table = dealTable(hand.map((r) => positionOf(r.word)), dictionary().pool);
  game = [];
  showFinal(false);
  nextRound();
}

function nextRound() {
  if (game && game.length >= CARDS_PER_GAME) return endGame();
  round = hand.pop()!;
  markSeen(round.word);
  dealRound();
}

function skipRound() {
  if (round.won || !game) return;
  game.push({ word: round.word, hinted: round.hinted, points: 0 });
  nextRound();
}

/** Puts the current card on the table. */
function dealRound() {
  turn++;
  clearTimeout(timer);
  input.value = "";
  clearAnswer();
  drawRound();
  drawModel();
  $("card").animate([{ transform: "translateY(-14px) rotate(-1.5deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
  input.focus({ preventScroll: true });
}

function showFinal(visible: boolean) {
  finished = visible;
  document.body.classList.toggle("finished", visible);
  show("final", visible);
}

const recordKey = () => `record-${lang}`;

function endGame() {
  turn++;
  clearTimeout(timer);
  const results = game!;
  const points = total(results);
  const won = results.filter((r) => outcome(r) !== "skipped").length;
  const record = Number(localStorage.getItem(recordKey())) || 0;
  if (points > record) localStorage.setItem(recordKey(), String(points));

  $("final-title").textContent = t().finalTitle(won, CARDS_PER_GAME);
  $("final-total").textContent = String(points);
  $("final-max").textContent = t().outOf(CARDS_PER_GAME * MAX_POINTS);
  $("record").textContent = points > record ? t().newRecord : t().record(record);
  $("copy-status").textContent = "";
  show("copy-text", false);
  const best = Math.max(...results.map((r) => r.points));
  let marked = false;
  $("recap").replaceChildren(
    ...results.map((r) => {
      const li = document.createElement("li");
      li.className = outcome(r);
      const word = Object.assign(document.createElement("strong"), { textContent: r.word });
      const score = Object.assign(document.createElement("span"), { className: "pts", textContent: String(r.points) });
      const phrase = Object.assign(document.createElement("p"), { textContent: r.phrase === undefined ? t().skipped : `“${r.phrase}”` });
      li.append(word, score, phrase);
      if (!marked && best > 0 && r.points === best) {
        marked = true;
        li.append(Object.assign(document.createElement("span"), { className: "best", textContent: t().best }));
      }
      return li;
    }),
  );
  showFinal(true);
  scrollTo({ top: 0 });
  $("final-title").focus({ preventScroll: true });
}

async function copyResult() {
  const results = game!;
  const won = results.filter((r) => outcome(r) !== "skipped").length;
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const text = t().share(won, CARDS_PER_GAME, squares(results), total(results)) + (local ? "" : `\n${location.origin}${location.pathname}`);
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = t().copied;
    show("copy-text", false);
  } catch {
    $("copy-status").textContent = t().copyFailed;
    const box = $<HTMLTextAreaElement>("copy-text");
    box.value = text;
    show("copy-text", true);
    box.select();
  }
}

/** Types the example by itself, guessing again after every word. No model needed. */
async function playDemo() {
  const mine = ++turn;
  const turnKey = `demo-${lang}`;
  const visit = Number(localStorage.getItem(turnKey)) || 0;
  localStorage.setItem(turnKey, String(visit + 1));
  demo = DEMOS[lang][visit % DEMOS[lang].length]!;
  const { word, phrase } = demo;
  const card = dictionary().meta.game.find((g) => g.word === word)!;
  table = dealTable([positionOf(word)], dictionary().pool);
  round = { ...card, demo: true, won: false, hinted: false };
  input.value = "";
  clearAnswer();
  drawRound();
  drawModel();
  await dictionary().vectors;
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await pause(900);
  const steps = demoSteps(demo);
  for (const step of steps) {
    while (input.value.length < step.length) {
      if (mine !== turn) return;
      input.value = phrase.slice(0, input.value.length + 1);
      await pause(45);
    }
    if (mine !== turn) return;
    await guess(step);
    await pause(260);
  }
}

function openMode() {
  clearTimeout(timer);
  drawTexts();
  show("examples-box", mode === "find");
  showFinal(mode === "play" && finished && !!game);
  if (mode === "play") {
    // Coming back to a game: same card, or the next step if it was already won.
    if (game && finished) return endGame();
    if (game) return round.won ? nextRound() : dealRound();
    return void (ai.state === "ready" ? newGame() : playDemo());
  }
  turn++;
  const examples = findExamples(lang);
  $("examples").replaceChildren(
    ...examples.map((text) => {
      const li = document.createElement("li");
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: text });
      b.addEventListener("click", () => {
        clearTimeout(timer);
        input.value = text;
        search();
      });
      li.append(b);
      return li;
    }),
  );
  clearAnswer();
  drawButtons();
  drawModel();
  input.value = examples[0]!;
  search();
}

// ------------------------------------------------------------------ events

ai.onState = () => {
  if (!round) return;
  drawModel();
};

input.addEventListener("input", () => {
  clearTimeout(timer);
  // Before the model exists, "find" waits for Enter: one letter should not cost a 140 MB download.
  if (mode === "find" && ai.state === "off") {
    clearAnswer();
    return;
  }
  timer = window.setTimeout(search, 200);
});
input.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  clearTimeout(timer);
  search();
});
$<HTMLFormElement>("form").addEventListener("submit", (e) => e.preventDefault());
$("start").addEventListener("click", () => {
  ai.start();
  newGame();
});
$("next").addEventListener("click", nextRound);
$("skip").addEventListener("click", skipRound);
$("again").addEventListener("click", newGame);
$("copy").addEventListener("click", () => void copyResult());
$("hint").addEventListener("click", () => {
  round.hinted = true;
  $("hint-text").textContent = t().hintText(round.hint);
  input.focus({ preventScroll: true });
});
$("retry").addEventListener("click", () => ai.retry());
$("modes").addEventListener("click", (e) => {
  const next = (e.target as HTMLElement).closest<HTMLElement>("[data-mode]")?.dataset.mode as Mode | undefined;
  if (!next || next === mode) return;
  mode = next;
  openMode();
});
$("theme").addEventListener("click", () => {
  theme = nextTheme(theme);
  localStorage.setItem("theme", theme);
  drawTheme();
});
$("langs").addEventListener("click", (e) => {
  const next = (e.target as HTMLElement).closest<HTMLElement>("[data-lang]")?.dataset.lang as Lang | undefined;
  if (!next || next === lang) return;
  lang = next;
  localStorage.setItem("lang", lang);
  game = undefined;
  finished = false;
  openMode();
});

// The first screen always explains itself with the demo.
round = { word: "", forbidden: [], hint: "", demo: true, won: false, hinted: false };
openMode();
