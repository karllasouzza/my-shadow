import type { ChatMessage } from "@/database/chat/types";
import { normalize } from "@/shared/safety/normalize";

const ASKS_TO_SEARCH =
  /\b(?:pesquis\w+|google|(?:busca|buscar|busque|procura|procurar|procure|olha|olhar|ve|ver|veja|acha|achar) (?:\w+ ){0,4}(?:na (?:internet|web|rede)|online|no site)|na internet)\b/;

/** What changes from day to day, so the model cannot know it. */
const CHANGES_DAILY =
  /\b(?:noticias?|manchetes?|previsao do tempo|vai chover|cotac(?:ao|oes)|(?:preco|valor) d[aeo]|quanto (?:custa|esta custando|esta o|esta a)|dolar|bitcoin|placar|quem (?:ganhou|venceu|esta ganhando)|resultado d[aeo] (?:jogo|eleicao|loteria|mega)|horario de funcionamento|em cartaz|ultimas? (?:versao|noticias?|novidades?)|aconteceu (?:hoje|ontem|esta semana) (?:no|na|em))\b/;

const LINK = /\bhttps?:\/\/|\bwww\./i;

/**
 * Whether to offer the web search. Small models search for no reason, or stop
 * telling a story, when they see the tool. Once a conversation needed it, it
 * stays: taking it away changes the start of the prompt, and the phone would
 * have to read the whole conversation again.
 */
export function wantsWeb(messages: readonly ChatMessage[]): boolean {
  return messages.some(({ role, content }) => {
    if (role !== "user") return false;
    const text = normalize(content);
    return (
      LINK.test(content) ||
      ASKS_TO_SEARCH.test(text) ||
      CHANGES_DAILY.test(text)
    );
  });
}
