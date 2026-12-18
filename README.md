# reverse-dictionary-pt

A **reverse dictionary**: describe a meaning and it finds the Portuguese word. Type *"arrumei com fita adesiva e arame"* (I fixed it with tape and wire) and get **gambiarra**, an improvised repair, even though its definition shares no words with your phrase.

It is a small project about **embeddings and semantic search**. The AI model runs **inside the browser**: no server, no API key, no cost, and what you type never leaves your device.

> 🇧🇷 Um dicionário ao contrário: você descreve o que quer dizer e ele acha a palavra. A busca é por significado (embeddings) e a IA roda inteira no navegador, sem servidor e sem custo. O projeto mede, com números, quanto isso é melhor do que uma busca comum.

![The phrase "arrumei com fita adesiva e arame" finds "gambiarra"; ordinary search finds nothing](docs/screenshot.png)

<!-- Demo: add the GIF here -->

## Does it work?

The 76 test descriptions were written **before** any model was run. The table shows how often an accepted word shows up first (top 1) or among the first five (top 5), in a dictionary of 273 words.

| Method | Top 1 | Top 5 |
| --- | --- | --- |
| Keyword search (BM25) | 21% | 34% |
| **Semantic search (MiniLM), used here** | **64%** | **86%** |
| Semantic + keyword, fused | 54% | 83% |
| Semantic search (multilingual E5 small) | 46% | 68% |

By type of question (top 5):

| | Keyword | Semantic |
| --- | --- | --- |
| Paraphrases ("bolinhas de gelo no telhado" → granizo), 54 | 30% | 80% |
| Reusing words from the definition ("medo de aranhas"), 10 | 100% | 100% |
| Questions in English, 12 | 0% | 100% |

All nine variants are in [`data/eval-results.md`](data/eval-results.md). Reproduce them with `npm run eval`; add `-- --misses` to list every mistake.

## How it works

```mermaid
flowchart LR
    subgraph once[Once, on my computer]
        W[273 words + definitions] --> M1[Model] --> I[(index.bin<br/>425 KB)]
    end
    subgraph browser[In the visitor's browser]
        Q[What you type] --> M2[Same model<br/>in a Web Worker] --> V[384 numbers]
        V --> S[Cosine similarity<br/>with every word]
        I --> S --> R[5 closest words]
    end
```

1. An **embedding model** turns a text into 384 numbers, placed so that texts with similar meanings end up close to each other.
2. Every entry of the dictionary is converted once (`npm run index`) and saved in a small file.
3. The page converts only what you type, then compares it with all the entries.

## Design decisions

- **No vector database.** Comparing against a few hundred vectors is a plain loop in [`src/search.ts`](src/search.ts). A database would add weight and solve nothing at this size.
- **A fair opponent.** The keyword side is BM25 with accent folding, stopwords and light stemming, not a straw man.
- **The download is a choice.** The model is about 140 MB, so nothing is fetched until you search for your own phrase. The example phrases have precomputed vectors and work right away.
- **The model runs in a Web Worker**, so typing never freezes, and late answers to older keystrokes are discarded.
- **It admits when it is guessing.** There is always a "closest" word, even for "hello". Below 55% similarity the page says it is not sure. On 22 off-topic phrases (`data/off-topic.txt`) that flags 16, but it also flags 11 of 65 good answers, so it is a warning and never hides the results.
- **Stale data is caught.** The index stores a hash of the words and model settings. Change a definition without rebuilding the index and the tests fail.

## What I learned / limitations

- **Combining both searches made it worse.** Hybrid search is common advice, and I expected it to win. Here most questions share no words with the right answer, so the keyword ranking mostly added noise.
- **Idioms are the weak spot.** "Pão-duro, mão de vaca" (literally *hard bread, cow's hand*: a cheapskate) returns *padeiro*, baker. The model reads the words, not the expression.
- **The similarity number is not a confidence level.** That wrong *padeiro* scores 64%, higher than many correct answers.
- **The test is small and biased.** The definitions and the questions were written together, and the best setup was picked using the same 76 questions. Expect lower numbers with other people's phrases.
- **The browser is not identical to Node.** The table was measured in Node. The same 76 questions inside the browser gave 64% / 84%: one answer fell out of the top 5.
- 273 words is a demo, not a real dictionary.

## Running it

Requirements: [Node.js](https://nodejs.org) 22.18+.

```bash
npm install
npm run dev
```

On Windows you can also double-click **`Abrir dicionario.bat`**.

| Command | |
| --- | --- |
| `npm test` | Search functions, data files and index freshness |
| `npm run eval` | Compare all methods (downloads both models the first time) |
| `npm run index` | Rebuild the vectors after editing `data/words.txt` |
| `npm run build` | Static site in `dist/`, ready for any static host |

## Built with

TypeScript, Vite, [Transformers.js](https://github.com/huggingface/transformers.js) and the model [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). No UI framework.
