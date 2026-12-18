export type Lang = "pt" | "en";

const pt = {
  title: "Dicionário ao contrário",
  headline: "Esqueceu a palavra? Descreva que eu acho.",
  intro: "No dicionário comum, você tem a palavra e procura o significado. Aqui é ao contrário: você escreve o significado e ele encontra a palavra.",
  label: "O que a palavra quer dizer?",
  placeholder: "Ex.: contar a alguém o que está te incomodando",
  find: "Achar a palavra",
  tryThese: "Ou toque em um exemplo:",
  note: "Roda no seu navegador: o que você escreve não sai do seu aparelho. Na primeira busca sua, ele baixa a IA (cerca de 140 MB, uma vez só).",
  loading: "Baixando a IA, só desta vez",
  starting: "Preparando a IA…",
  thinking: "Procurando…",
  ready: (ms: number) => `IA pronta no seu aparelho. Última busca: ${ms} ms.`,
  failed: "Não consegui baixar a IA. Confira a internet e tente de novo. Os exemplos continuam funcionando.",
  retry: "Tentar de novo",
  compare: "A mesma frase em dois tipos de busca:",
  semantic: "Busca com IA",
  semanticHint: "Entende a ideia, mesmo que você use outras palavras. Quanto maior o traço amarelo, mais parecido.",
  keyword: "Busca comum",
  keywordHint: "Só acha se as palavras que você escreveu estiverem na definição.",
  none: "Não achou nada: nenhuma definição tem essas palavras.",
  weak: (words: number) =>
    `Não tenho certeza. Escreva um significado, como “medo de lugar apertado”, ou tente de outro jeito. Eu só conheço ${words} palavras, então a sua pode não estar aqui. O mais perto que cheguei:`,
  numbersTitle: "Funciona mesmo?",
  numbers: (n: number, words: number) =>
    `Em um teste com ${n} descrições e ${words} palavras, quantas vezes a palavra certa ficou entre as 5 primeiras:`,
  weakness: "Onde a IA mais erra: expressões populares. “Pão-duro, mão de vaca” acha padeiro, não avarento.",
  switchTo: "English",
};

const en: typeof pt = {
  title: "Reverse dictionary",
  headline: "Forgot the word? Describe it and I'll find it.",
  intro: "In a normal dictionary you have the word and look up its meaning. Here it's the other way round: you write the meaning, in Portuguese or English, and it finds the Portuguese word.",
  label: "What does the word mean?",
  placeholder: "e.g. telling someone what is bothering you",
  find: "Find the word",
  tryThese: "Or tap an example:",
  note: "Runs in your browser: what you type never leaves your device. On your first search it downloads the AI (about 140 MB, once).",
  loading: "Downloading the AI, just this once",
  starting: "Starting the AI…",
  thinking: "Searching…",
  ready: (ms) => `AI ready on your device. Last search: ${ms} ms.`,
  failed: "Could not download the AI. Check your connection and try again. The examples still work.",
  retry: "Try again",
  compare: "The same phrase in two kinds of search:",
  semantic: "AI search",
  semanticHint: "Understands the idea, even if you use different words. The longer the yellow line, the closer the meaning.",
  keyword: "Ordinary search",
  keywordHint: "Only finds a word if what you typed is written in its definition.",
  none: "Found nothing: no definition has these words.",
  weak: (words) =>
    `I'm not sure. Write a meaning, like “fear of tight places”, or try other words. I only know ${words} words, so yours may not be here. The closest I got:`,
  numbersTitle: "Does it really work?",
  numbers: (n, words) =>
    `In a test with ${n} descriptions and ${words} words, how often the right word was in the first 5:`,
  weakness: "Where the AI fails most: idioms. “Pão-duro, mão de vaca” (a cheapskate) finds baker, not miser.",
  switchTo: "Português",
};

export const TEXTS: Record<Lang, typeof pt> = { pt, en };
