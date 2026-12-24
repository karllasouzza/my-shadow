/** A text that the Sombra keeps inside the app. Never a file of the phone. */
export interface SombraDocument {
  id: string;
  title: string;
  text: string;
  /** The text before the last change, so that it can be undone. */
  previousText?: string;
  /** Where it was written. It is deleted with that conversation. */
  conversationId: string;
  /** ISO 8601. */
  createdAt: string;
  updatedAt: string;
}
