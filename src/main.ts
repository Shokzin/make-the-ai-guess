import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import "@fontsource-variable/archivo";
import "./style.css";
import evalText from "../data/eval.txt?raw";
import wordsText from "../data/words.txt?raw";
import { type Entry, parseEval, parseWords } from "./data.ts";
import { ALL_EXAMPLES, EXAMPLES } from "./examples.ts";
import { type Lang, TEXTS } from "./i18n.ts";
import results from "./eval-results.json";
import meta from "./index-meta.json";
import { type Hit, KeywordIndex, semanticSearch } from "./search.ts";
import type { FromWorker, ToWorker } from "./worker.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLInputElement>("q");
const status = $("status");
const bar = $<HTMLProgressElement>("bar");
const retry = $<HTMLButtonElement>("retry");

const SHOWN = 5;
/**
 * Below this the page says it is not sure. Measured with data/eval.txt and data/off-topic.txt:
 * it flags 16 of 22 off-topic phrases, but also 11 of 65 right answers. So it warns, never hides.
 */
const WEAK = 0.55;

const words = parseWords(wordsText);
const questions = parseEval(evalText).length;
const keywordIndex = new KeywordIndex(words);

const vectors = fetch(`${import.meta.env.BASE_URL}index.bin`).then(async (res) => {
  if (!res.ok) throw new Error(`index.bin: HTTP ${res.status}`);
  return new Float32Array(await res.arrayBuffer());
});

let lang: Lang = navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en";
const t = () => TEXTS[lang];

// ---------------------------------------------------------------- drawing

type State = "idle" | "starting" | "loading" | "thinking" | "ready" | "failed";
let state: State = "idle";
let lastMs = 0;
let progress = 0;

function drawStatus() {
  const text = {
    idle: t().note,
    starting: t().starting,
    loading: t().loading,
    thinking: t().thinking,
    ready: t().ready(lastMs),
    failed: t().failed,
  }[state];
  // Written only when it changes, so screen readers don't repeat it at every percent.
  if (status.textContent !== text) status.textContent = text;
  bar.hidden = state !== "loading";
  bar.value = progress;
  $("percent").hidden = state !== "loading";
  $("percent").textContent = `${progress}%`;
  retry.hidden = state !== "failed";
}

function setState(next: State) {
  state = next;
  drawStatus();
}

function drawEntry(entry: Entry, strength?: number): HTMLLIElement {
  const li = document.createElement("li");
  const head = document.createElement("p");
  head.className = "head";
  const word = document.createElement("strong");
  word.lang = "pt-BR";
  word.textContent = entry.word;
  const cls = document.createElement("em");
  cls.textContent = entry.cls;
  head.append(word, " ", cls);
  if (strength !== undefined) {
    word.style.setProperty("--strength", String(Math.min(1, Math.max(0, strength))));
    const score = document.createElement("span");
    score.className = "score";
    score.textContent = `${Math.round(strength * 100)}%`;
    head.append(" ", score);
  }
  const def = document.createElement("p");
  def.lang = "pt-BR";
  def.textContent = entry.def;
  li.append(head, def);
  return li;
}

function drawSemantic(hits: Hit[]) {
  $("weak").hidden = !hits.length || hits[0]!.score >= WEAK;
  $("semantic").replaceChildren(...hits.map((h) => drawEntry(words[h.index]!, h.score)));
}

function clearResults() {
  for (const id of ["semantic", "keyword"]) $(id).replaceChildren();
  for (const id of ["weak", "none"]) $(id).hidden = true;
}

function drawKeyword(query: string) {
  const hits = keywordIndex.search(query, SHOWN);
  $("keyword").replaceChildren(...hits.map((h) => drawEntry(words[h.index]!)));
  $("none").hidden = hits.length > 0;
}

// --------------------------------------------------------------- searching

let worker: Worker | undefined;
let latest = 0;
let latestQuery = "";
let modelReady = false;
const cache = new Map<string, Float32Array>();

function startWorker(): Worker {
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  w.onmessage = async ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === "progress") {
      if (modelReady) return;
      progress = data.percent;
      setState(progress >= 100 ? "starting" : "loading");
      return;
    }
    if (data.type === "error") {
      console.error(data.message);
      if (data.id === latest || !modelReady) setState("failed");
      return;
    }
    const firstAnswer = !modelReady;
    modelReady = true;
    lastMs = Math.round(data.ms);
    // The text changed during the download: search for what is written now.
    if (firstAnswer && data.id !== latest) return void search(input.value);
    // Answers to older keystrokes arrive late: only the latest one counts.
    if (data.id !== latest) return;
    // Not input.value: the text may have changed while the model was working.
    cache.set(latestQuery, data.vector);
    await show(data.vector, data.id);
    setState("ready");
  };
  w.onerror = () => setState("failed");
  return w;
}

async function show(query: Float32Array, id: number) {
  const all = await vectors;
  if (id !== latest) return;
  drawSemantic(semanticSearch(query, all.subarray(0, meta.words * meta.dim), SHOWN));
}

async function search(raw: string) {
  const query = raw.trim();
  const id = ++latest;
  latestQuery = query;
  if (!query) {
    clearResults();
    if (state !== "loading" && state !== "starting") setState(modelReady ? "ready" : "idle");
    return;
  }
  drawKeyword(query);

  const example = ALL_EXAMPLES.indexOf(query);
  if (example >= 0) {
    const start = (meta.words + example) * meta.dim;
    await show((await vectors).subarray(start, start + meta.dim), id);
    if (id === latest) setState(modelReady ? "ready" : "idle");
    return;
  }
  const known = cache.get(query);
  if (known) {
    await show(known, id);
    if (id === latest) setState("ready");
    return;
  }
  // Nothing on screen may look like an answer to a question it did not receive.
  drawSemantic([]);
  setState(modelReady ? "thinking" : state === "loading" ? "loading" : "starting");
  worker ??= startWorker();
  worker.postMessage({ id, text: query } satisfies ToWorker);
}

// ------------------------------------------------------------------ events

let timer = 0;
input.addEventListener("input", () => {
  clearTimeout(timer);
  markExample();
  // Before the model exists, wait for Enter: typing one letter should not cost a 140 MB download.
  if (modelReady) {
    timer = window.setTimeout(() => void search(input.value), 250);
  } else {
    latest++; // results of the previous phrase must not sit under the new one
    clearResults();
  }
});
$<HTMLFormElement>("form").addEventListener("submit", (e) => {
  e.preventDefault();
  clearTimeout(timer);
  void search(input.value);
});
retry.addEventListener("click", () => {
  worker?.terminate();
  worker = undefined;
  void search(input.value);
});
$("lang").addEventListener("click", () => {
  const wasExample = ALL_EXAMPLES.includes(input.value);
  lang = lang === "pt" ? "en" : "pt";
  drawTexts();
  if (wasExample) pick(EXAMPLES[lang][0]!);
});

function markExample() {
  for (const b of document.querySelectorAll<HTMLButtonElement>("#examples button")) {
    b.setAttribute("aria-pressed", String(b.textContent === input.value));
  }
}

function pick(example: string) {
  clearTimeout(timer);
  input.value = example;
  markExample();
  void search(example);
}

function drawTexts() {
  document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  document.title = t().title;
  for (const el of document.querySelectorAll<HTMLElement>("[data-t]")) {
    el.textContent = t()[el.dataset.t as "title"];
  }
  input.placeholder = t().placeholder;
  $("lang").textContent = t().switchTo;
  $("lang").lang = lang === "pt" ? "en" : "pt-BR";
  $("weak").textContent = t().weak(words.length);
  $("numbers").textContent = t().numbers(questions, words.length);
  for (const [id, share] of [["share-sense", results.semantic.top5], ["share-words", results.keyword.top5]] as const) {
    $(id).textContent = `${Math.round(share * 100)}%`;
    $(id).style.setProperty("--v", String(share));
  }
  $("examples").replaceChildren(
    ...EXAMPLES[lang].map((text) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.addEventListener("click", () => pick(text));
      li.append(b);
      return li;
    }),
  );
  markExample();
  drawStatus();
}

drawTexts();
pick(EXAMPLES[lang][0]!);
