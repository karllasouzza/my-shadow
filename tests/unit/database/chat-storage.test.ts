import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

const TABLE = "chat_conversations";
const LEGACY = "obsPersist";

// ─── In-memory "disk" that survives simulated app restarts ───

interface FakeFile {
  key?: string;
  type?: string;
  data: Map<string, string>;
}

let disk: Map<string, FakeFile>;
let keychain: Map<string, string>;
let keychainFails: boolean;
let keychainDropsWrites: boolean;
/** Called before each write or removal; throw to simulate a crash. */
let onMutate: (op: "set" | "remove", file: string, key: string) => void;

function createMMKV(config: {
  id: string;
  encryptionKey?: string;
  encryptionType?: string;
}) {
  let file = disk.get(config.id);
  if (!file) {
    file = {
      key: config.encryptionKey,
      type: config.encryptionType,
      data: new Map(),
    };
    disk.set(config.id, file);
  }
  // Like the real MMKV, a wrong key discards what was in the file.
  if (file.key !== config.encryptionKey) file.data.clear();

  const { data } = file;
  return {
    isEncrypted: config.encryptionKey !== undefined,
    contains: (key: string) => data.has(key),
    getString: (key: string) => data.get(key),
    set: (key: string, value: string) => {
      onMutate("set", config.id, key);
      data.set(key, value);
    },
    remove: (key: string) => {
      onMutate("remove", config.id, key);
      return data.delete(key);
    },
    trim: () => {},
  };
}

mock.module("react-native-mmkv", () => ({ createMMKV }));

mock.module("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItem: (key: string) => {
    if (keychainFails) throw new Error("keystore unavailable");
    return keychain.get(key) ?? null;
  },
  setItem: (key: string, value: string) => {
    if (!keychainDropsWrites) keychain.set(key, value);
  },
}));

mock.module("expo-crypto", () => ({
  getRandomBytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
}));

// ─── Helpers ───

let launches = 0;

/** Evaluates database/chat from scratch, as a new app launch would. */
async function launchApp() {
  const chat = await import(`../../../database/chat/index.ts?l=${++launches}`);
  return {
    state$: chat.default,
    persisted: chat.areChatsPersisted as boolean,
    conversations: () => chat.default.conversations.get(),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

function conversation(id: string, text: string, updatedAt = "2026-01-01") {
  return {
    id,
    title: `Título ${id}`,
    messages: [
      { id: `${id}-1`, role: "user", content: text, createdAt: updatedAt },
      {
        id: `${id}-2`,
        role: "assistant",
        content: "Resposta com acento, emoji 🌙 e \"aspas\"",
        reasoning_content: "pensando",
        createdAt: updatedAt,
      },
    ],
    createdAt: "2026-01-01",
    updatedAt,
  };
}

function seedLegacy(chat: unknown) {
  disk.set(LEGACY, {
    data: new Map([
      ["userPreferences", '{"theme":"rose"}'],
      [TABLE, typeof chat === "string" ? chat : JSON.stringify(chat)],
    ]),
  });
}

const legacyData = () => disk.get(LEGACY)!.data;
const encryptedFiles = () =>
  [...disk.entries()].filter(([id]) => id !== LEGACY).map(([, file]) => file);

const oldChats = {
  conversations: {
    a: conversation("a", "um segredo"),
    b: conversation("b", "outro segredo"),
  },
  lastModelId: "qwen",
  lastWhisperModelId: "whisper-base",
  isReasoningEnabled: true,
};

let errorLog: ReturnType<typeof spyOn>;

beforeEach(() => {
  disk = new Map();
  keychain = new Map();
  keychainFails = false;
  keychainDropsWrites = false;
  onMutate = () => {};
  errorLog = spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => errorLog.mockRestore());

// ─── Tests ───

describe("encrypted chat storage", () => {
  it("saves new chats only in an AES-256 file and reopens them", async () => {
    const first = await launchApp();
    first.state$.conversations.set({ a: conversation("a", "um segredo") });
    await settle();

    const [file] = encryptedFiles();
    expect(file.type).toBe("AES-256");
    expect(file.key).toHaveLength(32);
    expect(file.data.get(TABLE)).toContain("um segredo");
    expect(legacyData().has(TABLE)).toBe(false);

    const second = await launchApp();
    expect(second.persisted).toBe(true);
    expect(second.conversations().a.messages[0].content).toBe("um segredo");
    expect(encryptedFiles()).toHaveLength(1);
  });

  it("generates a different key for each install", async () => {
    await launchApp();
    const firstKey = encryptedFiles()[0].key;
    disk = new Map();
    keychain = new Map();
    await launchApp();
    expect(encryptedFiles()[0].key).not.toBe(firstKey);
  });

  it("never opens an existing file with a new key when the key is lost", async () => {
    const first = await launchApp();
    first.state$.conversations.set({ a: conversation("a", "um segredo") });
    await settle();
    const [oldFile] = encryptedFiles();

    keychain.clear();
    const second = await launchApp();

    expect(second.persisted).toBe(true);
    expect(oldFile.data.get(TABLE)).toContain("um segredo");
    expect(encryptedFiles()).toHaveLength(2);
  });
});

describe("migration of plain-text chats", () => {
  it("moves everything, erases the original and keeps preferences", async () => {
    seedLegacy(oldChats);

    const app = await launchApp();

    expect(app.state$.get()).toEqual(oldChats);
    expect(JSON.parse(encryptedFiles()[0].data.get(TABLE)!)).toEqual(oldChats);
    expect([...legacyData().entries()]).toEqual([
      ["userPreferences", '{"theme":"rose"}'],
    ]);
  });

  it("overwrites the old file with filler after removing the chats", async () => {
    seedLegacy(oldChats);
    const ops: string[] = [];
    onMutate = (op, file, key) => {
      if (file === LEGACY) ops.push(`${op} ${key}`);
    };

    await launchApp();

    expect(ops).toEqual([
      "set __wipe",
      `remove ${TABLE}`,
      `remove ${TABLE}__m`,
      "set __wipe",
      "remove __wipe",
    ]);
  });

  it("does not bring back a chat deleted after the migration", async () => {
    seedLegacy(oldChats);
    const first = await launchApp();
    first.state$.conversations.set({ b: oldChats.conversations.b });
    await settle();

    const second = await launchApp();
    expect(Object.keys(second.conversations())).toEqual(["b"]);
  });

  it("loses nothing when interrupted at any write", async () => {
    // Count the writes of a full migration, then crash before each of them.
    seedLegacy(oldChats);
    let total = 0;
    onMutate = () => void total++;
    await launchApp();
    expect(total).toBeGreaterThan(5);

    for (let crashAt = 1; crashAt <= total; crashAt++) {
      disk = new Map();
      keychain = new Map();
      seedLegacy(oldChats);
      let count = 0;
      onMutate = () => {
        if (++count >= crashAt) throw new Error("app killed");
      };
      await launchApp();

      onMutate = () => {};
      const app = await launchApp();
      expect(app.state$.get()).toEqual(oldChats);
      expect([...legacyData().keys()]).toEqual(["userPreferences"]);
    }
  });

  it("merges when both files have chats, keeping the most recent version", async () => {
    const first = await launchApp();
    first.state$.conversations.set({
      a: conversation("a", "novo", "2026-03-01"),
      b: conversation("b", "antigo", "2026-02-01"),
      c: conversation("c", "só no cifrado"),
    });
    await settle();

    // An older build ran in between and saved plain text again.
    seedLegacy({
      conversations: {
        a: conversation("a", "velho", "2026-01-01"),
        b: conversation("b", "editado", "2026-04-01"),
        d: conversation("d", "só no texto puro"),
      },
    });

    const merged = (await launchApp()).conversations();
    expect(Object.keys(merged).sort()).toEqual(["a", "b", "c", "d"]);
    expect(merged.a.messages[0].content).toBe("novo");
    expect(merged.b.messages[0].content).toBe("editado");
  });

  it("leaves unreadable legacy data untouched", async () => {
    seedLegacy("{quebrado");
    const app = await launchApp();
    expect(app.persisted).toBe(true);
    expect(legacyData().get(TABLE)).toBe("{quebrado");
  });
});

describe("secure storage failures", () => {
  for (const [name, fail] of [
    ["cannot be read", () => (keychainFails = true)],
    ["does not save the key", () => (keychainDropsWrites = true)],
  ] as const) {
    it(`keeps chats in memory, never in plain text, when it ${name}`, async () => {
      seedLegacy(oldChats);
      const before = legacyData().get(TABLE);
      fail();

      const app = await launchApp();
      expect(app.persisted).toBe(false);
      app.state$.conversations.set({ x: conversation("x", "não salvar") });
      await settle();

      expect(app.conversations().x).toBeDefined();
      expect(encryptedFiles()).toHaveLength(0);
      expect(legacyData().get(TABLE)).toBe(before);
    });
  }
});
