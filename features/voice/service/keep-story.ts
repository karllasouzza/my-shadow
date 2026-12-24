import {
  continuesStory,
  storyTitle,
} from "@/features/voice/model/story-request";
import {
  appendToDocument,
  createDocument,
  listDocumentsFrom,
} from "@/shared/documents";

/**
 * Saves a story in the documents of the Sombra. The app does it, because small
 * models forget to call the tool.
 */
export function keepStory(
  request: string,
  story: string,
  conversationId: string,
  lastAnswer = "",
): void {
  const started =
    continuesStory(request) &&
    lastAnswer.trim() &&
    listDocumentsFrom(conversationId).find(({ text }) =>
      text.endsWith(lastAnswer.trim()),
    );
  const added = started && appendToDocument(started.id, story);
  if (added && added.ok) return;
  // A full document, or a story from before the documents, starts another one
  createDocument({ title: storyTitle(request), text: story, conversationId });
}
