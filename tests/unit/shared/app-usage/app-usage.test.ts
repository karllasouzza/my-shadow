import { beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("expo", () => ({ requireOptionalNativeModule: () => null }));

const { ConsentRequiredError, createAppUsage, DISCLOSURE_VERSION } =
  await import("@/shared/app-usage");
type Native = NonNullable<Parameters<typeof createAppUsage>[0]>;

const config = {
  wantLess: ["com.instagram.android"],
  wantMore: ["com.duolingo"],
  scrollMinutes: 2,
  forgottenDays: 3,
  remindersEnabled: false,
  reminderHour: 19,
};

function fakeNative() {
  let saved = JSON.stringify(config);
  let consentVersion = 0;
  const opened: string[] = [];
  const native = {
    isSupported: true,
    getStatus: async () =>
      JSON.stringify({
        scrollAccess: false,
        usageAccess: false,
        notifications: true,
        consentVersion,
      }),
    setConsent: async (version: number) => {
      consentVersion = version;
    },
    openScrollAccessSettings: async () => {
      opened.push("scroll");
    },
    getConfig: async () => saved,
    setConfig: async (json: string) => {
      saved = json;
    },
    getInterventions: async () => JSON.stringify([{ id: "1", kind: "outro" }]),
  } as unknown as Native;
  return { native, opened };
}

describe("appUsage", () => {
  let fake: ReturnType<typeof fakeNative>;
  beforeEach(() => {
    fake = fakeNative();
  });

  it("sem módulo nativo, informa que não há suporte e falha com clareza", async () => {
    const usage = createAppUsage(null);
    expect(usage.isSupported).toBe(false);
    await expect(usage.getStatus()).rejects.toThrow("Android 9");
  });

  it("só abre a configuração de rolagem depois do aceite", async () => {
    const usage = createAppUsage(fake.native);
    await expect(usage.openScrollAccessSettings()).rejects.toBeInstanceOf(
      ConsentRequiredError,
    );
    expect(fake.opened).toEqual([]);

    await usage.acceptDisclosure();
    expect((await usage.getStatus()).consentVersion).toBe(DISCLOSURE_VERSION);
    await usage.openScrollAccessSettings();
    expect(fake.opened).toEqual(["scroll"]);
  });

  it("muda só o campo informado", async () => {
    const usage = createAppUsage(fake.native);
    await usage.updateConfig({ scrollMinutes: 5 });
    expect(await usage.getConfig()).toEqual({ ...config, scrollMinutes: 5 });
  });

  it("recusa o mesmo app nas duas listas e valores fora do limite", async () => {
    const usage = createAppUsage(fake.native);
    await expect(
      usage.updateConfig({ wantLess: ["com.duolingo"] }),
    ).rejects.toThrow("com.duolingo");
    await expect(usage.updateConfig({ scrollMinutes: 0 })).rejects.toThrow();
    expect(await usage.getConfig()).toEqual(config);
  });

  it("recusa um registro em formato desconhecido", async () => {
    await expect(
      createAppUsage(fake.native).getInterventions(),
    ).rejects.toThrow();
  });
});
