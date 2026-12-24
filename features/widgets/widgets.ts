/** These names must match the ones in app.json. */
export const VOICE_WIDGET = "SombraFalar";
export const QUESTION_WIDGET = "SombraPergunta";

const APP_LINK = "myshadow://";

export const VOICE_LINK = `${APP_LINK}falar`;

export function voiceLinkFor(question: string): string {
  return `${APP_LINK}falar?pergunta=${encodeURIComponent(question)}`;
}

/** The question goes along, so the chat opens with it already in the field. */
export function chatLinkFor(question: string): string {
  const text = encodeURIComponent(question);
  return `${APP_LINK}conversar?pergunta=${text}&openedAt=${text}`;
}
