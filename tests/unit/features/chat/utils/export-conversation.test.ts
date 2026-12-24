import { beforeEach, expect, mock, spyOn, test } from "bun:test";
import { toast } from "sonner-native";

const saveText = mock(async (_name: string, _text: string) => true);
mock.module("expo", () => ({
  requireOptionalNativeModule: (name: string) =>
    name === "SaveFile" ? { saveText } : null,
}));

const { default: chatState$ } = await import("@/database/chat");
const { exportConversation } =
  await import("@/features/chat/utils/export-conversation");

const success = spyOn(toast, "success");
const failure = spyOn(toast, "error");

beforeEach(() => {
  for (const call of [saveText, success, failure]) call.mockClear();
  const createdAt = "2026-12-24T12:00:00.000Z";
  chatState$.conversations.set({
    c: {
      id: "c",
      title: "Ideias",
      messages: [{ id: "m", role: "user", content: "Oi, Sombra", createdAt }],
      createdAt,
    },
  });
});

test("salva a conversa guardada e avisa", async () => {
  await exportConversation("c");
  const [name, text] = saveText.mock.calls[0];
  expect(name).toMatch(/^Ideias .*\.txt$/);
  expect(text).toContain("Oi, Sombra");
  expect(success).toHaveBeenCalledTimes(1);
});

test("não diz que salvou quando a pessoa desiste", async () => {
  saveText.mockResolvedValueOnce(false);
  await exportConversation("c");
  expect(success).not.toHaveBeenCalled();
  expect(failure).not.toHaveBeenCalled();
});

test("avisa quando o arquivo não pôde ser salvo", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  saveText.mockRejectedValueOnce(new Error("The file could not be written"));
  await exportConversation("c");
  log.mockRestore();
  expect(success).not.toHaveBeenCalled();
  expect(failure).toHaveBeenCalledTimes(1);
});
