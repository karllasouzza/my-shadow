import chatState$ from "@/database/chat";
import {
  dismissInvitation,
  getInvitation,
} from "@/features/welcome/service/invitation";
import { expect, it } from "bun:test";

it("convida quem já tem conversas, sem apagar nada, e não insiste", () => {
  expect(getInvitation()).toBe("welcome");
  const conversation = { id: "c1", title: "Oi", messages: [] };
  chatState$.conversations.set({ c1: conversation } as never);
  expect(getInvitation()).toBe("card");
  dismissInvitation();
  expect(getInvitation()).toBe("none");
  expect(chatState$.conversations.c1.title.get()).toBe("Oi");
});
