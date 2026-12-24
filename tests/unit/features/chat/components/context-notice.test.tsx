import { describe, expect, it, mock } from "bun:test";
import type { ReactNode } from "react";
// @ts-expect-error react-dom ships no types and is only used by this test
import { renderToStaticMarkup } from "react-dom/server";

const Box = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
mock.module("react-native", () => ({ View: Box, Text: Box }));
mock.module("@/components/ui/text", () => ({ Text: Box }));
mock.module("@/components/ui/button", () => ({ Button: Box }));
mock.module("@/components/ui/icon", () => ({ Icon: Box }));
mock.module("lucide-react-native", () => ({ AlertCircle: Box }));
mock.module("@/features/memory/components/remember-action", () => ({
  RememberAction: () => null,
}));

const { ContextNotice } =
  await import("@/features/chat/components/context-notice");
const { UserBubble } = await import("@/features/chat/components/user-bubble");

describe("context-notice", () => {
  it("mostra o aviso de corte", () => {
    expect(renderToStaticMarkup(<ContextNotice cutMessages={2} />)).toContain(
      "Mensagens mais antigas não estão sendo lidas pelo modelo",
    );
  });

  it("não mostra o aviso quando tudo cabe", () => {
    expect(renderToStaticMarkup(<ContextNotice cutMessages={0} />)).toBe("");
  });

  it("mostra o texto de mensagem longa", () => {
    const html = renderToStaticMarkup(
      <UserBubble
        conversationId="a"
        message={{
          id: "1",
          role: "user",
          content: "Oi",
          createdAt: "2026-12-23T12:00:00.000Z",
          errorCode: "MESSAGE_TOO_LONG",
        }}
      />,
    );
    expect(html).toContain(
      "Esta mensagem é longa demais para o modelo. Envie um texto menor.",
    );
  });
});
