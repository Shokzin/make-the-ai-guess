# Make the AI guess

A word game, in **English and Portuguese**: the card shows a word, you describe it without using the forbidden ones, and an AI tries to guess it **live, while you type**.

Under the game it is a project about **embeddings and semantic search**. The model runs **inside the browser**: no server, no API key, no cost, and what you type never leaves your device.

> 🇧🇷 Um jogo em que você descreve uma palavra sem usar as proibidas e a IA tenta adivinhar enquanto você escreve. Por baixo é busca por significado (embeddings), rodando inteira no navegador, sem servidor e sem custo. Em português e em inglês.

![The card says "mirror"; the phrase "who is the fairest of them all on the wall" makes the AI guess it](docs/screenshot.png)

<!-- Demo: add the GIF here -->

A game has **5 cards**. The fewer words you use, the more points: up to 100 per card, half if you look at the hint, nothing if you skip. The best score stays on the device, and the result can be copied as a row of squares to challenge a friend:

```text
I made the AI guess 4 out of 5 🟩🟨⬛🟩🟩
226 points. Can you beat it?
```

There is also a **Find a word** mode, a reverse dictionary: write a meaning and get the word you forgot.

## Does the search work?

Each language has 76 test descriptions, written **before** any model was run. The table shows how often an accepted word is the first result (top 1) or among the first five (top 5), searching the whole dictionary.

| | Portuguese (273 words) | English (263 words) |
| --- | --- | --- |
| Keyword search (BM25) | 21% / 34% | 18% / 22% |
| **Semantic search (MiniLM), used here** | **64% / 86%** | **63% / 82%** |
| Semantic + keyword, fused | 54% / 83% | 43% / 76% |
| Semantic search (multilingual E5 small) | 46% / 68% | 49% / 80% |

Questions asked in the *other* language reach the right word in the top 5 every time (12 of 12 in each), while keyword search finds none.

Full tables: [Portuguese](data/pt/eval-results.md), [English](data/en/eval-results.md). Reproduce them with `npm run eval`; add `-- --misses` to list every mistake.

## How it works

```mermaid
flowchart LR
    subgraph once[Once, on my computer]
        W[Words + definitions] --> M1[Model] --> I[(one vector per word<br/>~420 KB per language)]
    end
    subgraph browser[In the player's browser, after each pause in typing]
        Q[Your description] --> R{Forbidden<br/>word?}
        R -->|yes| X[Not allowed]
        R -->|no| M2[Same model<br/>in a Web Worker] --> S[Cosine similarity<br/>with every word]
        I --> S --> G[3 guesses +<br/>how warm you are]
    end
```

1. An **embedding model** turns a text into 384 numbers, placed so that texts with similar meanings end up close to each other.
2. Every word and its definition are converted once (`npm run index`).
3. The page converts only what you type and compares it with all the words.

## Design decisions

- **The rules come from measurements.** With 54 candidate words and 3 guesses, 72% (Portuguese) and 77% (English) of the sample descriptions win on the first try. Asking for the exact word among the whole dictionary, only 28% and 34% did, which was no fun.
- **Every card can be won.** `npm run index` only deals a word if the AI guessed it at least once from a phrase that follows the rules. That phrase is the hint. Seven words per language failed and are never dealt.
- **No online ranking, on purpose.** It would need a server and a database, and scores sent by a browser are easy to fake. A local record and a result to share do the job for free.
- **No vector database.** Comparing against a few hundred vectors is a plain loop in [`src/search.ts`](src/search.ts).
- **The download is a choice.** The model is about 140 MB, so the first round plays by itself with precomputed vectors, and nothing is fetched until you press the button.
- **The model runs in a Web Worker**, so typing never freezes, and answers to older text are discarded.
- **Stale data is caught.** The index stores a hash of the words and settings. Change a definition without rebuilding it and the tests fail.

## What I learned / limitations

- **Combining both searches made it worse.** Hybrid search is common advice, but here most descriptions share no words with the answer, so the keyword ranking mostly added noise.
- **Idioms are the weak spot.** "Pão-duro, mão de vaca" (literally *hard bread, cow's hand*: a cheapskate) finds *baker*. "Forty winks after lunch" does not find *nap*.
- **Similarity is not confidence.** In *Find a word*, the page says "I'm not sure" below 55%. In English that flags 18 of 21 off-topic phrases, but also 27 of 62 good answers, so it is a warning and never hides the results.
- **The test is small and biased.** Definitions and questions were written together, and the best setup was picked using the same questions. The game phrases were also written to help the AI. Expect lower numbers with other people.
- **The browser is not identical to Node.** The tables were measured in Node. The Portuguese questions gave 64% / 84% inside the browser: one answer fell out of the top 5.
- The forbidden-word check compares word beginnings, so a determined cheater will get around it.

## Running it

Requirements: [Node.js](https://nodejs.org) 22.18+.

```bash
npm install
npm run dev
```

On Windows you can also double-click **`Abrir jogo.bat`**.

| Command | |
| --- | --- |
| `npm test` | Search, game rules, score, data files and index freshness |
| `npm run eval` | Compare all methods (downloads both models the first time) |
| `npm run index` | Rebuild the vectors and re-check the cards after editing `data/` |
| `npm run build` | Static site in `dist/`, ready for any static host |

## Built with

TypeScript, Vite, [Transformers.js](https://github.com/huggingface/transformers.js) and the model [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). No UI framework.
