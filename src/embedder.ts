import type { FromWorker, ToWorker } from "./worker.ts";

export type EmbedderState = "off" | "loading" | "starting" | "ready" | "failed";

/** Talks to the model in the worker. Only the latest request matters: older answers are cached but not delivered. */
export class Embedder {
  state: EmbedderState = "off";
  percent = 0;
  lastMs = 0;
  onState: () => void = () => {};
  private worker: Worker | undefined;
  private cache = new Map<string, Float32Array>();
  private pending = new Map<number, string>();
  private waiting: { text: string; resolve: (v: Float32Array) => void } | undefined;
  private nextId = 0;

  /** Vectors known in advance, such as the examples. */
  preload(text: string, vector: Float32Array) {
    this.cache.set(text, vector);
  }

  has(text: string) {
    return this.cache.has(text);
  }

  /** Starts the download. An empty text only warms the model up. */
  start() {
    if (this.worker) return;
    this.setState("starting");
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
    this.worker.onerror = () => this.fail("the worker could not start");
    this.post(this.waiting?.text ?? "ok");
  }

  /** Never resolves when a newer call replaces it. */
  embed(text: string): Promise<Float32Array> {
    const known = this.cache.get(text);
    if (known) {
      this.waiting = undefined;
      return Promise.resolve(known);
    }
    return new Promise((resolve) => {
      this.waiting = { text, resolve };
      if (this.state === "ready") this.post(text);
      else this.start();
    });
  }

  retry() {
    this.worker?.terminate();
    this.worker = undefined;
    this.pending.clear();
    this.start();
  }

  private post(text: string) {
    const id = ++this.nextId;
    this.pending.set(id, text);
    this.worker?.postMessage({ id, text } satisfies ToWorker);
  }

  private receive(msg: FromWorker) {
    if (msg.type === "progress") {
      if (this.state === "ready") return;
      this.percent = msg.percent;
      this.setState(msg.percent >= 100 ? "starting" : "loading");
      return;
    }
    if (msg.type === "error") return this.fail(msg.message);
    const text = this.pending.get(msg.id);
    this.pending.delete(msg.id);
    if (text === undefined) return;
    this.cache.set(text, msg.vector);
    this.lastMs = Math.round(msg.ms);
    const first = this.state !== "ready";
    this.setState("ready");
    const { waiting } = this;
    if (!waiting) return;
    if (waiting.text === text) {
      this.waiting = undefined;
      waiting.resolve(msg.vector);
    } else if (first) {
      // The text changed during the download: embed what is written now.
      this.post(waiting.text);
    }
  }

  private fail(message: string) {
    console.error(message);
    this.setState("failed");
  }

  private setState(state: EmbedderState) {
    this.state = state;
    this.onState();
  }
}
