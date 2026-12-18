# Make the AI guess

A word game, in **English, Portuguese and Spanish**: the card shows a word, you describe it without using the forbidden ones, and an AI tries to guess it **live, while you type**.

Under the game it is a project about **embeddings and semantic search**. The model runs **inside the browser**: no server, no API key, no cost, and what you type never leaves your device.

> 🇧🇷 Um jogo em que você descreve uma palavra sem usar as proibidas e a IA tenta adivinhar enquanto você escreve. Por baixo é busca por significado (embeddings), rodando inteira no navegador, sem servidor e sem custo. Em português, inglês e espanhol.

![The card says "strike"; the phrase "no trains today because the drivers are protesting" makes the AI guess it](docs/screenshot.png)

<!-- Demo: add the GIF here -->

A game has **5 cards**. The fewer words you use, the more points: up to 100 per card, half if you look at the hint, nothing if you skip. The best score stays on the device, and the result can be copied as a row of squares to challenge a friend:

```text
I made the AI guess 4 out of 5 🟩🟨⬛🟩🟩
226 points. Can you beat it?
```

The button in the corner changes the colours: there are four palettes, and a test checks that the text is readable in all of them (WCAG contrast of at least 4.5).

There is also a **Find a word** mode, a reverse dictionary: write a meaning and get the word you forgot.

## Does the search work?

Each language has 76 test descriptions, written **before** any model was run. The table shows how often an accepted word is the first result (top 1) or among the first five (top 5), searching the whole dictionary.

| | Portuguese (273 words) | English (263 words) | Spanish (251 words) |
| --- | --- | --- | --- |
| Keyword search (BM25) | 21% / 34% | 18% / 22% | 22% / 26% |
| **Semantic search (MiniLM), used here** | **64% / 86%** | **63% / 82%** | **55% / 76%** |
| Semantic + keyword, fused | 54% / 83% | 43% / 76% | 45% / 66% |
| Semantic search (multilingual E5 small) | 46% / 68% | 49% / 80% | 46% / 67% |

Each set includes 12 questions written in *another* language. All of them reach the right word in the top 5, while keyword search only finds 3: Portuguese words that look like the Spanish ones.

Full tables: [Portuguese](data/pt/eval-results.md), [English](data/en/eval-results.md), [Spanish](data/es/eval-results.md). Reproduce them with `npm run eval`; add `-- --misses` to list every mistake.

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

- **The rules come from measurements.** The AI gets 3 guesses among 50 words drawn for each game. That way 69% (Portuguese), 75% (English) and 67% (Spanish) of the sample descriptions win on the first try. Choosing among all 128 Portuguese words, only 52% did, and it was frustrating.
- **Some words were guessed all the time.** "Gambiarra" was a wrong guess for 27% of the Portuguese phrases: its vector sits close to almost anything, a known effect called *hubness*. Each word now has its average similarity with ordinary phrases partly subtracted before ranking. In the test that led to this, "gambiarra" fell to 16% and the number of phrases that win stayed the same.
- **Every card can be won.** `npm run index` tries each card against all the words at once, and only deals it if the AI gets it from a phrase that follows the rules. That phrase is the hint. 91 of 128 cards passed in Portuguese, 103 of 125 in English and 87 of 125 in Spanish.
- **Cards don't repeat** until the player has seen them all, even after closing the page.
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
| `npm run index` | Rebuild the vectors and re-check the cards after editing `data/` (`-- es` for one language) |
| `npm run build` | Static site in `dist/`, ready for any static host |

## Built with

TypeScript, Vite, [Transformers.js](https://github.com/huggingface/transformers.js) and the model [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). No UI framework.
