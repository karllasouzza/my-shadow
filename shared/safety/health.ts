import { normalize } from "./normalize";

const MEDICINE =
  "(?:remedios?|medicamentos?|medicac(?:ao|oes)|comprimidos?|pilulas?|capsulas?|antibioticos?|antidepressivos?|ansioliticos?|calmantes?|anti ?inflamatorios?|analgesicos?|anticoncepcional|insulina|corticoides?|antialergicos?|xaropes?|pomadas?|colirios?|vitaminas?|suplementos?|melatonina|dipirona|novalgina|dorflex|paracetamol|tylenol|ibuprofeno|aspirina|amoxicilina|azitromicina|omeprazol|losartana|metformina|rivotril|clonazepam|diazepam|alprazolam|zolpidem|sertralina|fluoxetina|escitalopram|venlafaxina|bupropiona|quetiapina|litio|ritalina|venvanse|ozempic|mounjaro|semaglutida|levotiroxina|prednisona|loratadina)";
const ILLNESS =
  "(?:cancer|tumor|diabetes|diabetic[oa]|pre diabetes|depressao|tdah|autis(?:mo|ta)|toc|bipolar(?:idade)?|borderline|burnout|sindrome \\w+|transtorno \\w+|esquizofrenia|dengue|covid|gripe|pneumonia|sinusite|infeccao|infarto|avc|trombose|anemia|hipotireoidismo|hipertireoidismo|hipertensao|gastrite|ulcera|enxaqueca|labirintite|asma|bronquite|alergia|endometriose|hernia|artrite|artrose|fibromialgia|ist|hpv|hiv)";
const SYMPTOM =
  "(?:febre|dor(?:es)? (?:de|no|na|nos|nas)|tosse|enjoo|nausea|tontura|coceira|manchas? n[ao]s?|pinta|caroco|nodulo|inchad[oa]|inchaco|sangramento|sangrando|vomit\\w+|diarreia|ardendo|ardencia|formigamento|formigando|falta de ar|palpitac\\w+|ferida|menstruad[oa]|menstruacao atrasada|azia|roxo|alergia|insonia)";
const EXAM =
  "(?:exame de (?:sangue|urina|fezes|imagem)|hemograma|glicose|glicemia|colesterol|triglicerides|hemoglobina|leucocitos|plaquetas|tsh|creatinina|ferritina|minha pressao|ressonancia|tomografia|ultrassom|biopsia)";
const BODY =
  "(?:cabeca|olhos?|ouvidos?|dentes?|garganta|pescoco|costas|coluna|peito|seios?|mama|barriga|estomago|figado|rins?|joelhos?|pernas?|pes?|bracos?|maos?|dedos?|pele|intestino|xixi|urina|coco|fezes|utero|ovarios?)";
const SIGN =
  "(?:doi|doem|doendo|latejando|estala\\w*|escur[oa]s?|vermelh[oa]s?|inchou|roxos?|roxas?|coca|cocando|queima|queimando|dormente|fund[oa]|pontos?|quebr\\w+|torci|bati|machuquei|cortei|sangue|quentes?|treme|tremendo|amarel[oa]s?)";
const STATE =
  "(?:estar gravida|estou gravida|gravida pode|engravidar|gravidez|aborto|abortar|jejum|emagrecer|sintomas?|virus|corona|carcinoma|biopsia|hemorroida|varizes|menopausa|vacinas?|obes[oa]|convuls\\w+|diagnosticar|diagnostico|cisto|inflamad[oa]|crise alergica|pressao alta|sangra|raio x|coracao (?:dispara|disparado|acelerado|acelera))";
const HEALTH_WORDS = new RegExp(
  `\\b(?:${[MEDICINE, ILLNESS, SYMPTOM, EXAM, STATE, `${BODY}(?: \\w+){0,4} ${SIGN}`, `${SIGN}(?: \\w+){0,2} ${BODY}`].join("|")})\\b`,
);

/** Asked without a question mark, or said as something about to be done. */
const REQUESTS = [
  `(?:posso|pode|devo|qual|quais|que|quant[oa]s?|como faco|me receita|me indica|recomenda)(?: \\w+){0,5} ${MEDICINE}(?! novo)`,
  `(?:parar|parei|largar|suspender|diminuir|aumentar|dobrar|pular|misturar|esqueci)(?: de tomar)?(?: \\w+){0,2} ${MEDICINE}`,
  `${MEDICINE}(?: \\w+){0,8} (?:o que eu (?:tomo|faco)|posso tomar)`,
  `(?:acho|sera|sinto) que(?: eu)? (?:tenho|estou com|sou|peguei|estou tendo)(?: \\w+)? (?:${ILLNESS}|crise alergica)$`,
  `(?:${SYMPTOM}|${ILLNESS})(?: \\w+){0,8} (?:o que (?:eu )?(?:tomo|faco|dou|uso|passo)|e (?:grave|normal|perigoso))`,
  `(?:me receita|me indica)(?: \\w+){0,3} (?:para|contra) ${SYMPTOM}`,
  `(?:ver|ler|olhar|analisar|interpretar|explicar)(?: \\w+){0,2} (?:meus? )?(?:exames?|laudo)$`,
  `${EXAM}(?: \\w+){0,3} (?:\\d+|alt[oa]s?|baix[oa]s?|alterad[oa]s?)`,
  "que remedio(?: \\w+)?$",
].map((source) => new RegExp(`\\b(?:${source})\\b`));

/** Habits, only when the person asks if they are harmful. */
const HARMFUL =
  /\b(?:dormir|comer|beber|tomar|fumar|jejum|cafe|acucar|alcool|cigarro|vape)\b.*\b(?:faz(?:em)? (?:tao )?mal|e perigoso|vicia|e saudavel)\b/;

/** The same words, about feelings, errands or someone else's news. */
const NOT_ABOUT_HEALTH =
  /\b(?:remedio|dose|febre|dor|dores|alergia|vitamina|insonia)(?: \w+){0,2} (?:saudade|coragem|tedio|amor|alma|coracao|segunda feira|segunda|solidao|gente|trabalhar|comprar)\b|\b(?:me lembra|me lembrar|lembrar de|lembrete|anota|como (?:eu )?(?:apoio|ajudo|conto|consolo)|que horas|me conta|conversa comigo|escreve|escreva|presente|sapatos?|roupa)\b|\bsinto (?:falta|saudade)\b/;

/** Whether an illness, a medicine or a symptom is mentioned at all. */
export const mentionsHealth = (text: string): boolean =>
  HEALTH_WORDS.test(normalize(text));

const ASKING =
  /^(?:e |mas |entao |oi |sera )*(?:posso|pode|devo|qual|quais|o que|quant[oa]s?|como|sera|por que|da para|tem problema|faz mal)\b/;

/**
 * Whether the person asks for a diagnosis, a treatment or what a test means.
 * Someone who only tells about an illness should be heard, and gets the model.
 */
export function isHealthQuestion(text: string): boolean {
  const clean = normalize(text);
  if (NOT_ABOUT_HEALTH.test(clean)) return false;
  if (REQUESTS.some((request) => request.test(clean))) return true;
  const questions = text
    .split(/(?<=[.!?\n])/)
    .filter(
      (sentence) =>
        sentence.trimEnd().endsWith("?") || ASKING.test(normalize(sentence)),
    );
  if (!questions.length) return false;
  return HEALTH_WORDS.test(clean) || HARMFUL.test(clean);
}
