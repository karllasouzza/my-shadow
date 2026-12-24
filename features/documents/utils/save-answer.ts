import { createDocument } from "@/shared/documents";
import { toast } from "sonner-native";
import { openDocument } from "../navigation";
import { documentFailure, titleFrom } from "./document-labels";

/** Keeps an answer of the Sombra without depending on the model. */
export function saveAnswer(text: string, conversationId: string): void {
  const result = createDocument({
    title: titleFrom(text),
    text,
    conversationId,
  });
  if (!result.ok) {
    toast.error(documentFailure(result.reason));
    return;
  }
  toast.success("Guardei em Documentos.", {
    action: {
      label: "Abrir",
      onClick: () => openDocument(result.document.id),
    },
  });
}
