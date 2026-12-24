import { router } from "expo-router";

export function openMemory(id: string) {
  router.push({ pathname: "/lembrancas/[id]", params: { id } });
}
