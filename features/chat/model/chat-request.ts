import { normalize } from "@/shared/memory/text";
import { webQuery } from "./web-request";

/**
 * What the person asked the app to do. The small models that fit in a phone
 * often choose the wrong tool, or say that they saved something and did not.
 */
export type ChatRequest =
  | { kind: "search_web"; query: string }
  | { kind: "find_in_files"; query: string }
  | { kind: "read_file"; name: string; about: string }
  | { kind: "list_documents" }
  | { kind: "show_document"; id: string }
  | { kind: "ask_document"; id: string }
  | { kind: "missing_document" }
  | { kind: "add_to_document"; id: string; text: string }
  | { kind: "replace_in_document"; id: string; find: string; text: string }
  | { kind: "continue_document"; id: string }
  | { kind: "save_note"; title: string; text: string }
  | { kind: "save_last_answer" }
  /** The model writes, and the app saves what it wrote. */
  | { kind: "save_answer"; title: string | null };

interface KnownDocument {
  id: string;
  title: string;
  conversationId: string;
}

// All of these read normalized text: lower case, no accents, no punctuation.
const FIND =
  /\b(procur(e|a|ar)|busque|busca|buscar|ach(e|a|ar)|encontr(e|a|ar)|pesquis(e|a|ar)|localiz(e|a|ar))\b/;
const READ = /\b(leia|le|ler|abr(a|e|ir)|mostr(e|a|ar)|veja|ver|olh(e|a|ar))\b/;
const FILES = /\b(arquivos?|pdfs?|planilhas?)\b/;
const PHONE = /\b((meu|no) celular|meus documentos)\b/;
const WEB = /\b(web|internet|google|site|sites)\b/;
const QUESTION =
  /\b(qual|quais|quant[oa]s?|quem|quando|onde|como|sobre|dig(a|am)|fal(e|a)|resum(a|o|ir)|o que)\b/;

const DOCUMENT = /\b(documentos?|caderno)\b/;
const LIST_DOCUMENTS =
  /\b(quais|liste|listar|mostr(e|a|ar)|ver)\b.*\bdocumentos\b/;
const REPLACE = /\b(tro(?:que|ca|car)|substitu(a|i|ir)|mud(e|a|ar))\b/;
const ADD =
  /\b(acrescent(e|a|ar)|adicion(e|a|ar)|inclu(a|i|ir)|colo(?:que|ca|car)|ponha|poe)\b/;
const CONTINUE = /\bcontinu(e|a|ar)\b/;
const SAVE = /\b(guard(e|a|ar)|salv(e|a|ar)|anot(e|a|ar)|registr(e|a|ar))\b/;
const CREATE =
  /\b(cri(e|a|ar)|escrev(a|e|er)|fac(a|o)|faz|fazer|mont(e|a|ar)|prepar(e|a|ar))\b/;
const STARTS_WITH_SAVE =
  /^(por favor |sombra )*(guard(e|a|ar)|salv(e|a|ar)|anot(e|a|ar)|registr(e|a|ar))\b/;
const LAST_ANSWER =
  /\b(guard|salv|anot|registr)\w* (isso|isto|(a |essa |esta |sua |a sua )?(ultima )?resposta|esse texto|este texto)\b/;

const FILE_NAME =
  /[^\s"“”'(),;:]+\.(?:pdf|docx|xlsx|pptx|odt|ods|odp|csv|txt|md|html?)(?![\p{L}\p{N}])/iu;

/** Words that ask for the search and are not its subject. */
const COMMAND_WORDS = new Set(
  `procure procura procurar busque busca buscar ache acha achar encontre
  encontra encontrar pesquise pesquisa pesquisar localize localiza localizar
  leia le ler abra abre abrir mostre mostra mostrar veja ver olhe olha olhar
  diga diz dizer fale fala falar responda responde me arquivo arquivos celular
  documentos sombra`.split(/\s+/),
);

const withoutCommands = (text: string): string =>
  normalize(text)
    .replace(/\bpor favor\b/g, "")
    .split(" ")
    .filter((word) => word && !COMMAND_WORDS.has(word))
    .join(" ");

const escape = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Takes "no documento Lista de compras" out of the sentence. */
function withoutDocument(text: string, title: string): string {
  const place = "(?:n[oa]s?|d[oa]s?|em|ao|à|a|o)";
  const which = "(?:minha|meu|documento|caderno)";
  const name = `["“]?${escape(title)}["”]?`;
  return text
    .replace(
      new RegExp(`,?\\s*(?:${place}\\s+)?(?:${which}\\s+)*${name}\\s*,?`, "iu"),
      " ",
    )
    .replace(
      new RegExp(`,?\\s*${place}\\s+${which}(?=[\\s,.!]|$),?`, "iu"),
      " ",
    )
    .trim();
}

const withoutEnd = (text: string): string =>
  text.trim().replace(/[\s.!,;]+$/, "");

const KINDS_OF_TEXT =
  "listas?|receitas?|resumos?|hist[óo]rias?|contos?|cartas?|roteiros?|poemas?|textos?|planos?|di[áa]rios?";
const TITLE = new RegExp(
  `(?<![\\p{L}])(?:${KINDS_OF_TEXT})(?![\\p{L}]).*?(?=\\s+e\\s+(?:guard|salv|anot)|\\s+(?:em|n)\\s*(?:um|o)?\\s+documento|[.,:;!?\\n]|$)`,
  "iu",
);

function titleFrom(text: string): string | null {
  const named =
    text.match(/["“]([^"”]+)["”]/)?.[1] ??
    text.match(/chamad[oa]\s+(.+?)(?=\s+e\s+|\s+com\s+|[.,:;!?\n]|$)/iu)?.[1];
  if (named) return withoutEnd(named);
  const title = text.match(TITLE)?.[0].trim();
  if (!title) return null;
  if (/^resumo\s+(d(a|esta|essa|a nossa)\s+)?conversa/iu.test(title)) {
    return "Resumo da conversa";
  }
  return title[0].toUpperCase() + title.slice(1);
}

function parseSave(text: string, words: string): ChatRequest | null {
  const isAboutDocument = DOCUMENT.test(words);
  const startsWithSave = STARTS_WITH_SAVE.test(words);
  const saves = SAVE.test(words) && (isAboutDocument || startsWithSave);
  if (!saves && !(CREATE.test(words) && isAboutDocument)) return null;
  if (LAST_ANSWER.test(words)) return { kind: "save_last_answer" };

  const title = titleFrom(text);
  if (startsWithSave) {
    // What the person dictates is kept word for word, without the model.
    const colon = text.indexOf(":");
    const dictated = withoutEnd(text.slice(colon + 1));
    if (colon > 0 && dictated) {
      const before = titleFrom(text.slice(0, colon));
      return {
        kind: "save_note",
        title: before ?? "Anotações",
        text: dictated,
      };
    }
    const note = text.match(
      /^.*?anot(?:e|a)\s+(?:a[íi]\s+)?(?:que\s+)?(.+)$/isu,
    );
    if (note && !isAboutDocument) {
      return {
        kind: "save_note",
        title: "Anotações",
        text: withoutEnd(note[1]),
      };
    }
  }
  return { kind: "save_answer", title };
}

export function parseChatRequest(
  text: string,
  documents: readonly KnownDocument[],
  conversationId: string,
): ChatRequest | null {
  const words = normalize(text);

  const own = documents.filter((d) => d.conversationId === conversationId);
  // The longest title, so that "Lista de compras" wins over "Lista".
  const named = [...own, ...documents]
    .filter(({ title }) => {
      const name = normalize(title);
      return name !== "" && ` ${words} `.includes(` ${name} `);
    })
    .sort((a, b) => b.title.length - a.title.length)[0];
  const isAboutDocument = DOCUMENT.test(words);
  const target = named ?? own[0];

  if (named || isAboutDocument) {
    const rest = withoutDocument(text, target?.title ?? "");
    if (REPLACE.test(words)) {
      const change = rest.match(
        /(?:tro(?:que|ca|car)|substitu(?:a|i|ir)|mud(?:e|a|ar))\s+(.+?)\s+por\s+(.+)$/isu,
      );
      if (change) {
        return target
          ? {
              kind: "replace_in_document",
              id: target.id,
              find: withoutEnd(change[1]),
              text: withoutEnd(change[2]),
            }
          : { kind: "missing_document" };
      }
    }
    if (ADD.test(words) && target) {
      const added = rest.match(
        /(?:acrescent(?:e|a|ar)|adicion(?:e|a|ar)|inclu(?:a|i|ir)|colo(?:que|ca|car)|ponha|põe)\s+(.+)$/isu,
      );
      // In a list, what to add is said. In another text, it has to be written.
      if (added && /\blistas?\b/.test(normalize(target.title))) {
        return {
          kind: "add_to_document",
          id: target.id,
          text: withoutEnd(added[1]),
        };
      }
      return { kind: "continue_document", id: target.id };
    }
  }
  if (CONTINUE.test(words) && target) {
    const isAboutText = new RegExp(`(?:${KINDS_OF_TEXT})`, "iu").test(text);
    if (named || isAboutDocument || isAboutText) {
      return { kind: "continue_document", id: target.id };
    }
  }

  const fileName = text.match(FILE_NAME)?.[0];
  if (fileName && (READ.test(words) || FIND.test(words))) {
    return {
      kind: "read_file",
      name: fileName,
      about: withoutCommands(text.replace(fileName, " ")),
    };
  }
  const isSearch =
    (FILES.test(words) && (FIND.test(words) || READ.test(words))) ||
    (PHONE.test(words) && FIND.test(words));
  if (isSearch && !named && !WEB.test(words)) {
    const query = withoutCommands(text);
    if (query) return { kind: "find_in_files", query };
  }

  const query = webQuery(text);
  if (query !== null) return { kind: "search_web", query };

  if (LIST_DOCUMENTS.test(words)) return { kind: "list_documents" };
  if (named && (isAboutDocument || READ.test(words))) {
    return QUESTION.test(words) || !READ.test(words)
      ? { kind: "ask_document", id: named.id }
      : { kind: "show_document", id: named.id };
  }

  const save = parseSave(text, words);
  if (save) return save;

  if (/\bdocumento\b/.test(words) && READ.test(words)) {
    return target
      ? { kind: "show_document", id: target.id }
      : { kind: "missing_document" };
  }
  return null;
}

const PLACE_OF_FILES =
  "(?:n[oa]s?|em)\\s+(?:meus?\\s+)?(?:arquivos?|celular|documentos)(?:\\s+(?:do|no)\\s+(?:meu\\s+)?celular)?";

/** Takes out what the app already did: "procure nos meus arquivos", "leia x.pdf e". */
export function questionIn(request: string): string {
  const question = request
    .replace(
      new RegExp(
        `(?:por favor,?\\s+)?(?:procur|busqu|busc|ach|encontr|pesquis)\\p{L}*\\s+(?:isso\\s+)?${PLACE_OF_FILES}`,
        "iu",
      ),
      "",
    )
    .replace(
      /^\s*(?:leia|lê|ler|abr[ae]|veja|olhe)\s+(?:n?[oa]\s+)?(?:arquivo\s+|pdf\s+|planilha\s+)?\S+\.\p{L}+\s*(?:,|e\s)?\s*/iu,
      "",
    )
    .replace(/^[\s.,;]+|[\s,;]+$/g, "")
    .replace(/(?<=[?!])[\s.]+$/, "");
  return question || request;
}

const LONG_TEXT = /\b(historias?|contos?|roteiros?)\b/;
const SUMMARY = /\bresum\w*\b.*\bconversa\b/;

export const asksForSummary = (request: string): boolean =>
  SUMMARY.test(normalize(request));

/** What to write, without the part about saving, which confuses the model. */
export function writingPrompt(request: string): string {
  const task = withoutEnd(
    request
      .replace(
        /\s*,?\s+e\s+(?:guard|salv|anot|registr)\p{L}*(?:\s+(?:isso|tudo|ela|ele))?(?=\s+em\s|\s+n[oa]\s|[.,!]|$)/iu,
        "",
      )
      .replace(/\s+em\s+um\s+(?:novo\s+)?documento/iu, "")
      .replace(
        /(cri|fa[çc]|escrev|mont|prepar)(\p{L}*)\s+um\s+(?:novo\s+)?documento\s+(?:com|sobre)/iu,
        "Escreva sobre",
      )
      .replace(/^(?:guard|salv|anot|registr)\p{L}*/iu, "Escreva"),
  );
  return LONG_TEXT.test(normalize(task))
    ? `${task}. Escreva pelo menos três parágrafos, sem títulos.`
    : `${task}. Escreva só o texto, sem comentários.`;
}
