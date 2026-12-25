import type { CatSex, Treatment } from "@/database/profile/types";
import { normalize } from "@/shared/memory/text";

/**
 * The small models that fit in a phone read "trate no feminino" and still write
 * "você está cansado". The app fixes the words that agree with the person. It
 * only knows this list and these phrases: a word about somebody else that stays
 * wrong is better than one that was right and gets changed.
 */
const STEMS =
  `abalad abatid abençoad aborrecid acolhid acompanhad acordad admirad
  afastad agitad agradecid alegrad aliviad amad animad ansios apaixonad apoiad
  apreensiv assustad atent atrasad bonit brav calm cansad cansadíssim
  capacitad cercad cert chatead comprometid concentrad conectad confus convencid
  convidad corajos criativ cuidados curios decepcionad dedicad desanimad
  descansad desgastad desmotivad determinad dispost distraíd empenhad
  empolgad encantad energizad entediad entusiasmad envolvid equilibrad errad
  esforçad esgotad estressad exaust excluíd fascinad focad fortalecid
  frustrad generos grat honrad incomodad indecis indispost inquiet
  insatisfeit insegur inspirad interessad irritad isolad lind machucad
  magoad maravilhos motivad nervos ocupad organizad orgulhos perdid perfeit
  poderos preocupad preparad pront protegid querid realizad reconhecid
  recuperad relaxad renovad resolvid respeitad revigorad revitalizad satisfeit segur
  sensibilizad sobrecarregad sossegad sozinh surpres talentos tens tranquil
  tímid valorizad vitorios únic`.split(/\s+/);

const ADJECTIVE = `(?:${STEMS.join("|")})`;

/** What may stand between "você" and the word that agrees with it. */
const BETWEEN = `(?:(?:não|já|ainda|sempre|também|só|se|deve|devia|pode|vai|está|esta|tá|estava|esteja|estiver|estar|estado|é|era|foi|fosse|for|seja|ser|ter|tenha|teria|fica|ficou|ficar|fique|sente|sentiu|sentir|sinta|sentindo|sentido|parece|parecia|anda|andou|continua|merece|um\\s+pouco|um\\s+pouquinho|muito|bem|bastante|super|tão|mais|menos|meio|feliz|triste|confiante|contente|forte|capaz|alegre|leve|e|ou|\\p{L}+mente),?\\s+)`;

const word = (body: string) =>
  new RegExp(`(?<![\\p{L}-])${body}(?![\\p{L}-])`, "giu");

/** "você está muito feliz e orgulhos|o", "sentir-se cansad|o". */
const ABOUT_PERSON = (end: string) =>
  word(
    `((?:você,?\\s+${BETWEEN}{1,8}|(?:sentir|sente|sentindo|sinta)-se\\s+${BETWEEN}{0,4}|(?:se\\s+)sentir\\s+${BETWEEN}{0,4})${ADJECTIVE})${end}`,
  );
/** The other words of the same list: "cansada, frustrad|o e sozinh|o". */
const NEXT_IN_LIST = (right: string, wrong: string) =>
  word(
    `(${ADJECTIVE}${right}(?:,\\s+(?:e\\s+)?|\\s+(?:e|ou|mas)\\s+)${BETWEEN}{0,2}${ADJECTIVE})${wrong}`,
  );
const WELCOME = (end: string) => word(`(bem[- ]vind)${end}`);
/** "animado(a)", "orgulhosa(o)", "ajudá-lo(a)". */
const BOTH = new RegExp(
  `(?<![\\p{L}-])(${ADJECTIVE}|bem[- ]vind|car|obrigad|\\p{L}+-l)[oa]\\s?(?:\\([oa]\\)|\\/[oa](?!\\p{L}))`,
  "giu",
);
const FIRST_PERSON =
  /(?:^|[^\p{L}])(?:estou|sou|fico|fiquei|estava|me sinto)\s+(?:\p{L}+\s+){0,2}$/iu;
/** Only when the cat speaks of what it does for the person. */
const OBJECT = (end: string) =>
  word(
    `((?:posso|prazer(?:\\s+em)?|aqui\\s+para|vou|quero|gostaria\\s+de|feliz\\s+em|pront[oa]\\s+para)\\s+(?:te\\s+)?(?:ajudá|conhecê|ouvi|apoiá|auxiliá|lembrá|recebê|acompanhá|atendê|parabenizá|incentivá|motivá|animá)-l)${end}`,
  );
/** A way to call the person: "Bom dia, meu querido!" */
const CALLED = {
  feminine: /(?<=^|[,.!?]\s)meu (querid|amig|car)o(?=[,.!?]|$)/giu,
  masculine: /(?<=^|[,.!?]\s)minha (querid|amig|car)a(?=[,.!?]|$)/giu,
};

const likeCase = (sample: string, text: string) =>
  sample[0] === sample[0].toUpperCase()
    ? text[0].toUpperCase() + text.slice(1)
    : text;

function buildFix(treatment: "feminine" | "masculine", catEnd: "a" | "o") {
  const isFeminine = treatment === "feminine";
  const [right, wrong] = isFeminine ? ["a", "o"] : ["o", "a"];
  const single = [WELCOME(wrong), ABOUT_PERSON(wrong), OBJECT(wrong)];
  const list = NEXT_IN_LIST(right, wrong);

  return (text: string): string => {
    let fixed = text.replace(BOTH, (_, start: string, at: number) =>
      // The cat agrees with itself, whoever the person is.
      /^obrigad$/iu.test(start) || FIRST_PERSON.test(text.slice(0, at))
        ? start + catEnd
        : start + right,
    );
    for (const pattern of single) {
      fixed = fixed.replace(pattern, (_, start: string) => start + right);
    }
    // Each round fixes one more word of the list.
    for (let round = 0; round < 4; round++) {
      const next = fixed.replace(list, (all, start: string, at: number) =>
        FIRST_PERSON.test(fixed.slice(0, at)) ? all : start + right,
      );
      if (next === fixed) break;
      fixed = next;
    }
    return fixed.replace(CALLED[treatment], (all, stem: string) =>
      likeCase(all, `${isFeminine ? "minha" : "meu"} ${stem}${right}`),
    );
  };
}

const NEUTRAL_OBJECT = OBJECT("[oa](?:\\s?\\([oa]\\))?");
const NEUTRAL_WELCOME = word("(?:seja\\s+)?bem[- ]vind[oa](?:\\s?\\([oa]\\))?");

/** "ajudá-lo" goes back to "ajudar". */
const PLAIN_ENDING: Record<string, string> = { á: "a", ê: "e" };

/**
 * Only the phrases that have a common form without gender. There is no such
 * form for "cansado", so that one stays as the model wrote it.
 */
const fixNeutral = (text: string): string =>
  text
    .replace(NEUTRAL_OBJECT, (_, start: string) =>
      start
        .replace(
          /(\p{L}+)(\p{L})-l$/iu,
          (__, stem: string, vowel: string) =>
            `te ${stem}${PLAIN_ENDING[vowel] ?? vowel}r`,
        )
        .replace(/te te /iu, "te "),
    )
    .replace(NEUTRAL_WELCOME, (all) => likeCase(all, "boas-vindas"));

const FIXES = {
  male: {
    neutral: fixNeutral,
    feminine: buildFix("feminine", "o"),
    masculine: buildFix("masculine", "o"),
  },
  female: {
    neutral: fixNeutral,
    feminine: buildFix("feminine", "a"),
    masculine: buildFix("masculine", "a"),
  },
};

function buildCatFix(sex: CatSex) {
  const [right, wrong] = sex === "female" ? ["a", "o"] : ["o", "a"];
  /** "estou muito animad|o" */
  const aboutItself = word(
    `((?:estou|sou|fico|fiquei|estava|me\\s+sinto)\\s+(?:aqui,?\\s+)?${BETWEEN}{0,4}${ADJECTIVE})${wrong}`,
  );
  /** Not "você é obrigado a ...". */
  const thanks = new RegExp(
    `(?<=^|[.!?,]\\s|muito\\s)(obrigad)${wrong}(?!\\s+a\\s|\\p{L})`,
    "giu",
  );
  const kind = /(?<=\bsou\s)(?:um gato|uma gata)(?:\s+pret[oa])?(?!\p{L})/giu;

  return (text: string): string =>
    text
      .replace(aboutItself, (_, start: string) => start + right)
      .replace(thanks, (_, start: string) => start + right)
      .replace(kind, (all) => {
        const cat = sex === "female" ? "uma gata" : "um gato";
        return /pret/iu.test(all) ? `${cat} pret${right}` : cat;
      });
}
const CAT_FIXES = { female: buildCatFix("female"), male: buildCatFix("male") };

/** In a text for or about somebody else, "você" may not be the person. */
const FOR_SOMEONE_ELSE =
  /\b(escrev\w*|redij\w*|reescrev\w*|traduz\w*|corrij\w*|revis\w*|cartas?|e ?mails?|bilhetes?|convites?|poemas?|contos?|historias?|dialogos?|roteiros?|letra de musica)\b/;

/**
 * Makes an answer agree with how the person wants to be spoken to and, once
 * chosen, with the sex of the cat. Safe to call on an unfinished answer.
 */
export function agreeWith(
  answer: string,
  treatment: Treatment | undefined,
  request = "",
  catSex?: CatSex,
): string {
  if (!treatment && !catSex) return answer;
  if (FOR_SOMEONE_ELSE.test(normalize(request))) return answer;
  const agreed = treatment
    ? FIXES[catSex ?? "male"][treatment](answer)
    : answer;
  return catSex ? CAT_FIXES[catSex](agreed) : agreed;
}
