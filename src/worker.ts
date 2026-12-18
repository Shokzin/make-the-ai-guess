/// <reference lib="webworker" />
// The model runs here, outside the main thread, so typing never freezes.
import { env, type FeatureExtractionPipeline, pipeline } from "@huggingface/transformers";
import { CHOSEN } from "./model.ts";

export type ToWorker = { id: number; text: string };
export type FromWorker =
  | { type: "progress"; percent: number }
  | { type: "vector"; id: number; vector: Float32Array; ms: number }
  | { type: "error"; id: number; message: string };

env.allowLocalModels = false;

const send = (msg: FromWorker) => self.postMessage(msg);
const { model } = CHOSEN;
let loading: Promise<FeatureExtractionPipeline> | undefined;

function load() {
  let shown = -1;
  const files = new Map<string, { loaded: number; total: number }>();
  loading ??= pipeline("feature-extraction", model.id, {
    dtype: model.dtype,
    progress_callback: (p) => {
      if (p.status !== "progress") return;
      files.set(p.file, { loaded: p.loaded, total: p.total });
      const all = [...files.values()];
      const loaded = all.reduce((s, f) => s + f.loaded, 0);
      const total = all.reduce((s, f) => s + f.total, 0);
      const percent = total ? Math.floor((loaded / total) * 100) : 0;
      if (percent === shown) return; // thousands of events, only 100 worth drawing
      shown = percent;
      send({ type: "progress", percent });
    },
  });
  // A failed download must not stick: the next try starts over.
  loading.catch(() => (loading = undefined));
  return loading;
}

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    const extract = await load();
    const start = performance.now();
    const out = await extract(model.queryPrefix + data.text, { pooling: model.pooling, normalize: true });
    const vector = Float32Array.from(out.data as Float32Array);
    send({ type: "vector", id: data.id, vector, ms: performance.now() - start });
  } catch (err) {
    send({ type: "error", id: data.id, message: err instanceof Error ? err.message : String(err) });
  }
};
