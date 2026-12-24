import { isStoryTitle, storyTitle } from "@/features/voice/model/story-request";
import { documentFailure } from "@/features/documents/utils/document-labels";
import {
  appendToDocument,
  createDocument,
  listDocumentsFrom,
  type SombraDocument,
} from "@/shared/documents";

/** The last story told in a conversation. */
export const lastStory = (conversationId: string): SombraDocument | undefined =>
  listDocumentsFrom(conversationId).find(({ title }) => isStoryTitle(title));

/**
 * Saves a story in the documents of the Sombra. The app does it, because small
 * models forget to call the tool.
 */
export function keepStory(
  request: string,
  story: string,
  conversationId: string,
  continued?: SombraDocument,
): { documentIds?: string[]; problem?: string } {
  const added = continued && appendToDocument(continued.id, story);
  // A story that does not fit in its document goes on in another one
  const result = added?.ok
    ? added
    : createDocument({
        title: continued?.title ?? storyTitle(request),
        text: story,
        conversationId,
      });
  if (result.ok) return { documentIds: [result.document.id] };
  // Without the documents there is nothing to say after each story
  return result.reason === "unavailable"
    ? {}
    : { problem: documentFailure(result.reason) };
}
