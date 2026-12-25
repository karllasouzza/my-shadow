import type { NudgeCounts, UsedOpening } from "@/database/memory/types";
import { observable } from "@legendapp/state";
import { beforeEach, describe, expect, it, mock } from "bun:test";

const chat$ = observable<{ conversations: Record<string, object> }>({
  conversations: {},
});
const memory$ = observable<{ openings: UsedOpening[]; nudges?: NudgeCounts }>({
  openings: [],
});
let isOn = true;
let memoryStatus = "on";
mock.module("@/database/chat", () => ({ default: chat$ }));
mock.module("@/database/memory", () => ({ default: memory$ }));
mock.module("@/features/chat/model/app-action", () => ({
  isOnlyConversation: ([{ content }]: { content: string }[]) =>
    !content.startsWith("Anota"),
}));
mock.module("@/features/voice/service/voice-choice", () => ({
  bringsUpTopics: () => isOn,
}));
mock.module("@/shared/memory", () => ({
  getMemoryStatus: () => memoryStatus,
  listMemories: () => [
    { id: "p", text: "Quero ler mais", pinned: true },
    { id: "s", text: "Um segredo", pinned: false },
  ],
}));
mock.module("@/shared/profile", () => ({
  getProfile: () => ({ name: "Karlla", goals: [] }),
}));

const { countNudge, findOpening, rememberOpening } =
  await import("@/features/voice/service/topics");

const user = (content: string) => ({ id: content, role: "user", content });
const save = (id: string, messages: object[], updatedAt = new Date()) =>
  chat$.conversations[id].set({ id, messages, updatedAt });

beforeEach(() => {
  isOn = true;
  memoryStatus = "on";
  chat$.conversations.set({});
  memory$.set({ openings: [{ kind: "first", item: "first", at: 0 }] });
});

describe("topics", () => {
  it("retoma o que a pessoa contou, e não o que ela pediu (PRO-02)", () => {
    save("a", [
      user("Oi. Quero voltar a estudar inglês."),
      user("Anota que amanhã tem prova."),
      user("Qual é a capital da França?"),
      user("Obrigada!"),
    ]);
    const opening = findOpening("a");
    expect(opening?.kind).toBe("resumed");
    expect(opening?.text).toContain("Quero voltar a estudar inglês.");
    // A new call does not tell what is in another conversation
    expect(findOpening(null)?.kind).toBe("pinned");
  });

  it("só usa lembrança fixada, e com a memória ligada (PRO-02)", () => {
    expect(findOpening(null)?.text).toContain("Quero ler mais");
    memoryStatus = "off";
    expect(findOpening(null)?.kind).toBe("moment");
  });

  it("é neutra quando houve ajuda há menos de 7 dias (PRO-04)", () => {
    const helped = (days: number) => [
      {
        role: "assistant",
        content: "",
        helpRisk: "life",
        createdAt: new Date(Date.now() - days * 86_400_000).toISOString(),
      },
    ];
    save("a", helped(6));
    expect(findOpening(null)?.kind).toBe("neutral");
    save("a", helped(8));
    expect(findOpening(null)?.kind).toBe("pinned");
  });

  it("desligado, só responde ao toque no widget (PRO-21)", () => {
    isOn = false;
    expect(findOpening(null)).toBeNull();
    expect(findOpening(null, "E aí?")).toMatchObject({
      kind: "widget",
      text: "E aí?",
    });
  });

  it("guarda só o tipo, o identificador e a data, e conta as falas (PRO-02, PRO-22)", () => {
    rememberOpening({ kind: "pinned", item: "p", text: "Um segredo" });
    expect(JSON.stringify(memory$.openings.peek())).not.toContain("segredo");
    expect(memory$.openings.peek().at(-1)).toMatchObject({ item: "p" });
    countNudge("cut");
    countNudge("cut");
    expect(memory$.nudges.peek()).toMatchObject({ answered: 0, cut: 2 });
  });
});
