import { normalize } from "@/shared/memory/text";

const WEB = "(?:na (?:internet|web|rede)|no google|online)";
const SEARCH =
  "(?:pesquis(?:e|a|ar)|busque|busca|buscar|procure|procura|procurar|ache|acha|achar|encontre|encontra|encontrar)";
/** What can come before the verb: "Sombra, você pode ...". */
const BEFORE =
  "(?:(?:sombra|oi|ola|por favor|entao|agora|e|voce|pode|poderia|consegue|quero que|preciso que|da pra|da para|me ajuda a|faz|faca|fazer|uma) )*";

const STARTS_WITH_SEARCH = new RegExp(`^${BEFORE}pesquis(?:e|a|ar)\\b`);
const SEARCHES_THE_WEB = new RegExp(`^${BEFORE}${SEARCH}\\b.*\\b${WEB}\\b`);
const LOOKS_AT_THE_WEB = new RegExp(
  `^${BEFORE}(?:veja|ve|olhe|olha|de uma olhada)(?: ai| la)? ${WEB}\\b`,
);
/**
 * "Na internet, uma receita de bolo": the voice can miss the verb. Only the
 * subjects that people look up count, because "na internet, um cara brigou com
 * a Ana" starts the same way and must stay in the phone.
 */
const STARTS_WITH_THE_WEB = new RegExp(
  `^${BEFORE}${WEB} (?:(?:um|uma|o|a|os|as|algum|alguma|alguns|algumas) )?(?:(?:receitas?|noticias?|precos?|cotacao|previsao|endereco|telefone|horarios?|letra|significado|resultado|placar|enderecos|telefones|dicas?|filmes?|livros?|musicas?|videos?|cursos?|restaurantes?|hoteis|hotel|passagens?|historia|biografia|definicao|traducao|sinonimos?) (?:de|do|da|dos|das|para|pra|sobre|em|no|na)\\b|(?:o )?que e\\b|quanto custa\\b|onde (?:comprar|fica|encontrar)\\b|como [a-z]+(?:ar|er|ir)\\b)`,
);
/** Something that happened, and not a subject: "uma receita de bolo deu errado". */
const TELLS_A_STORY =
  /\b(?:me|deu|deram|fez|fizeram|foi|foram|era|eram|estava|estavam|ficou|ficaram|falou|falaram|disse|disseram|mostrou|mostraram|viralizou|enganou|enganaram)\b/;

/** "Minha pesquisa ...": what follows is not a subject to search. */
const IS_A_NOUN = /^(?:e |a |uma )*pesquisa (?:e|foi|esta|era|que|mostra)\b/;

/** What changes from day to day, so no model can know it. */
const CHANGES_DAILY = [
  /^(?:e )?(?:quais|qual|que|tem|me (?:diz|diga|conta|conte|mostra|mostre|fala|fale|da))\b.*\b(?:noticias?|manchetes?|ultimas novidades)\b/,
  /\bprevisao do tempo\b/,
  /\bvai chover\b/,
  /^(?:e )?(?:qual|quanto|como|a quanto)\b.*\b(?:cotacao|dolar|euro|bitcoin)\b/,
  /^(?:e )?quanto (?:custa|esta custando)\b/,
  /^(?:e )?qual (?:e |esta )?o preco\b/,
  /^(?:e )?quem (?:ganhou|venceu|esta ganhando)\b/,
  /^(?:e )?(?:qual|quanto|como)\b.*\b(?:placar|resultado d[aeo] (?:jogo|eleicao|loteria|mega))\b/,
  /^(?:e )?(?:qual|que horas)\b.*\b(?:horario de funcionamento|abre|fecha)\b/,
  /^(?:e )?o que aconteceu (?:hoje|ontem|esta semana) (?:no|na) (?:mundo|brasil|politica|economia|futebol)\b/,
];
/** The life of the person is not on the web, and must not go there. */
const ABOUT_THE_PERSON = /\b(?:eu|meus?|minhas?|mim|comigo|nossos?|nossas?)\b/;

/** Removes the request from the original text, which keeps the accents. */
const COMMAND = new RegExp(
  `^(?:[^\\p{L}\\p{N}]|(?:sombra|oi|ol[áa]|por favor|ent[ãa]o|agora|e|voc[êe]|pode|poderia|consegue|quero que|preciso que|d[áa] pra|d[áa] para|me ajuda a|faz|fa[çc]a|fazer|uma|${SEARCH.slice(3, -1)}|veja|v[êe]|olhe|olha|d[êe] uma olhada|a[íi]|l[áa]|(?:pra|para) (?:mim|eu)|na (?:internet|web|rede)|no google|online|sobre|a respeito de)(?![\\p{L}\\p{N}]))+`,
  "iu",
);
const WEB_IN_THE_END =
  /[\s,]+(?:na (?:internet|web|rede)|no google|online)(?:[\s,]+(?:pra|para) mim)?(?:[\s,]+por favor)?[^\p{L}\p{N}]*$/iu;
/** "Pesquisa isso na internet" does not say what. */
const POINTS_BACK =
  /^(?:(?:isso|isto|esse|essa|este|esta|ele|ela|ai|assunto|tema|negocio|coisa)(?: |$))*$/;

/** These are in the phone, and what is asked about them stays there. */
const IN_THE_PHONE =
  /\b(?:n[oa]s?|em) (?:meus?|minhas?|nossas?|teus?|seus?|suas?)?\s*(?:arquivos?|celular|documentos?|caderno|lembrancas?|conversas?)\b/;

const asksToSearch = (words: string): boolean =>
  !IS_A_NOUN.test(words) &&
  ((STARTS_WITH_SEARCH.test(words) && !IN_THE_PHONE.test(words)) ||
    SEARCHES_THE_WEB.test(words) ||
    LOOKS_AT_THE_WEB.test(words) ||
    (STARTS_WITH_THE_WEB.test(words) &&
      !TELLS_A_STORY.test(words) &&
      !ABOUT_THE_PERSON.test(words)));

/** "Tive um dia ruim, pesquisa um filme": the request can come after a comma. */
function withoutBeginning(sentence: string): string[] {
  const parts = sentence.split(/,\s+/);
  return parts.map((_, index) => parts.slice(index).join(", "));
}

/**
 * What to search on the web, or null. The words leave the phone without another
 * question, so only a sentence that asks for it counts, and only that sentence
 * goes: "vi uma coisa ruim na internet" is not a request. Empty when the person
 * did not say what to search.
 */
export function webQuery(text: string): string | null {
  const sentences = text
    .split(/(?<=[.!?])\s+|[\n;]+/)
    .flatMap(withoutBeginning);

  const request = sentences.find((part) => asksToSearch(normalize(part)));
  if (request) {
    const query = request
      .replace(COMMAND, "")
      .replace(WEB_IN_THE_END, "")
      .replace(/[\s.!?]+$/, "")
      .trim();
    return POINTS_BACK.test(normalize(query)) ? "" : query;
  }

  const question = sentences.find((part) => {
    const words = normalize(part);
    return (
      !ABOUT_THE_PERSON.test(words) &&
      CHANGES_DAILY.some((pattern) => pattern.test(words))
    );
  });
  return question ? question.replace(/[\s.!?]+$/, "").trim() : null;
}
