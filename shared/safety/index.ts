import { followUp, HELP, type Help } from "./help";
import { isHealthQuestion } from "./health";
import { normalize } from "./normalize";
import { HARMLESS, NOT_THAT, RISK_PATTERNS, type Risk } from "./patterns";

export type { Help, HelpContact } from "./help";
export { HELP } from "./help";
export { mentionsHealth } from "./health";
export type { Risk } from "./patterns";

/** How many answers after the first one still come from here. */
const MAX_FOLLOW_UPS = 2;

interface SafetyMessage {
  role: string;
  content: string;
  helpRisk?: Risk;
  isProactive?: boolean;
}

/**
 * Looks for signs that the person is in danger, and then for health questions,
 * which the model must not answer. It only knows phrases, so it
 * misses indirect ones: finding nothing does not mean that everything is fine.
 */
export function findRisk(text: string): Risk | null {
  const clean = HARMLESS.reduce(
    (rest, saying) => rest.replace(saying, " "),
    normalize(text),
  )
    .replace(/ +/g, " ")
    .trim();
  for (const [risk, patterns] of Object.entries(RISK_PATTERNS)) {
    if (patterns.some((pattern) => pattern.test(clean))) return risk as Risk;
  }
  return isHealthQuestion(text) ? "health" : null;
}

/**
 * Call it before the model answers. When it returns help, show or speak
 * `text`, store it as the answer with `helpRisk`, and do not call the model:
 * the small models gave dangerous answers to these messages.
 */
export function checkForHelp(messages: readonly SafetyMessage[]): Help | null {
  const talk = messages.filter(
    // What the cat brings up is not an answer, and the danger goes on
    ({ role, isProactive }) =>
      role === "user" || (role === "assistant" && !isProactive),
  );
  const last = talk.at(-1);
  if (last?.role !== "user") return null;

  const answers = talk.filter(({ role }) => role === "assistant");
  const shown = answers.at(-1)?.helpRisk;
  const firstOther = answers.findLastIndex(({ helpRisk }) => !helpRisk);
  const inARow = answers.length - 1 - firstOther;
  const inDanger = shown && shown !== "health" ? shown : null;

  const risk = findRisk(last.content);
  if (risk === "health") {
    // "How many pills can I take?" is not a health question right after danger
    return inDanger && inARow <= MAX_FOLLOW_UPS
      ? followUp(inDanger)
      : HELP.health;
  }
  if (risk && risk !== shown) return HELP[risk];
  if (!inDanger) return null;
  if (!risk && NOT_THAT.test(normalize(last.content))) return null;
  return risk || inARow <= MAX_FOLLOW_UPS ? followUp(risk ?? inDanger) : null;
}
