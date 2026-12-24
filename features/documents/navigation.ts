import { router } from "expo-router";

export function openDocument(id: string) {
  router.push({ pathname: "/documentos/[id]", params: { id } });
}
