import chatState$ from "@/database/chat";
import {
  chatModelArrivals$,
  noteDownloadedModel,
} from "@/shared/ai/models/arrival";
import { beforeEach, describe, expect, it } from "bun:test";

describe("noteDownloadedModel", () => {
  beforeEach(() => {
    chatState$.lastModelId.set(null);
    chatModelArrivals$.set(0);
  });

  it("chooses the first chat model and tells the open screens", () => {
    noteDownloadedModel("a", "gguf");

    expect(chatState$.lastModelId.get()).toBe("a");
    expect(chatModelArrivals$.get()).toBe(1);
  });

  it("keeps the model already in use", () => {
    chatState$.lastModelId.set("a");
    noteDownloadedModel("b", "gguf");

    expect(chatState$.lastModelId.get()).toBe("a");
  });

  it("ignores a listening model", () => {
    noteDownloadedModel("ouvir", "bin");

    expect(chatState$.lastModelId.get()).toBeNull();
    expect(chatModelArrivals$.get()).toBe(0);
  });
});
