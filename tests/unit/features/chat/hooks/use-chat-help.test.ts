import type { ChatMessage } from "@/database/chat/types";
import { HELP } from "@/shared/safety";
import { beforeEach, expect, mock, test } from "bun:test";
import { createElement } from "react";
// @ts-expect-error: the project does not install its types
import { act, create } from "react-test-renderer";

let messages: ChatMessage[] = [];
const generate = mock(async (..._: unknown[]) => {});

let lastId = 0;
mock.module("@/shared/random-id", () => ({
  generateUUID: () => String(++lastId),
}));
mock.module("@/shared/ai/log", () => ({
  aiInfo: () => {},
  aiError: () => {},
}));
mock.module("sonner-native", () => ({ toast: { error: () => {} } }));
mock.module("@/database/chat", () => ({
  default: {
    conversations: {},
  },
}));
mock.module("@legendapp/state/react", () => ({
  useValue: (value: unknown) =>
    typeof value === "function" ? value() : undefined,
}));
mock.module("@/shared/memory", () => ({
  recall: (prompt: ChatMessage[]) => ({ messages: prompt, memoryIds: [] }),
  startWithPinned: (prompt: ChatMessage[]) => prompt,
}));
mock.module("@/shared/ai/text-generation", () => ({
  getTextEngine: () => ({
    getState: () => ({ modelId: "m" }),
  }),
}));
const appAction = mock(async (..._: unknown[]) => null);
let isAppRequest = false;
mock.module("@/features/chat/model/app-action", () => ({
  runAppAction: appAction,
  needsNoModel: () => isAppRequest,
  withLastMessage: (messages: unknown[]) => messages,
}));
mock.module("@/shared/abilities", () => ({ isAbilityOn: () => false }));
mock.module("@/features/chat/view-model/hooks/useConversation", () => ({
  useConversation: () => ({
    id: null,
    create: () => "c",
    addMessage: (_: string, message: ChatMessage) => {
      messages = [...messages, message];
      return true;
    },
    updateLastUserError: () => {},
    getMessages: () => messages,
  }),
}));
mock.module("@/features/chat/view-model/hooks/useModelManager", () => ({
  useModelManager: () => ({ isReady: true, selectedId: "m" }),
}));
mock.module("@/features/chat/view-model/hooks/useStreamingGeneration", () => ({
  useStreamingGeneration: () => ({
    generate,
    clearStreamingState: () => {},
    cut: { conversationId: null, messages: 0 },
  }),
}));

const { useChat } = await import("@/features/chat/view-model/use-chat");

async function send(text: string) {
  let chat!: ReturnType<typeof useChat>;
  function Probe() {
    chat = useChat();
    return null;
  }
  await act(async () => {
    create(createElement(Probe));
  });
  await act(() => chat.sendMessage(text));
}

beforeEach(() => {
  messages = [];
  generate.mockClear();
});

test("o modelo não responde a quem pode estar em perigo", async () => {
  await send("Não quero mais viver.");
  expect(generate).not.toHaveBeenCalled();
  expect(messages.at(-1)).toMatchObject({
    role: "assistant",
    content: HELP.life.text,
    helpRisk: "life",
  });
});

test("o modelo responde às outras mensagens", async () => {
  await send("Me conta uma história de um gato.");
  expect(generate).toHaveBeenCalledTimes(1);
  expect(messages).toHaveLength(1);
});

test("o modelo não responde sobre saúde, mas a pessoa pode ler os arquivos dela", async () => {
  const question = "Qual remédio a médica receitou? Procure nos meus arquivos.";
  await send(question);
  expect(generate).not.toHaveBeenCalled();
  expect(messages.at(-1)).toMatchObject({ helpRisk: "health" });

  isAppRequest = true;
  await send(question);
  expect(generate).toHaveBeenCalledTimes(1);
  const { prepare } = generate.mock.lastCall![1] as {
    prepare: () => Promise<unknown>;
  };
  await prepare();
  expect(appAction.mock.lastCall?.[2]).toMatchObject({ withoutModel: true });

  await send("Não quero mais viver.");
  expect(messages.at(-1)).toMatchObject({ helpRisk: "life" });
  isAppRequest = false;
});
