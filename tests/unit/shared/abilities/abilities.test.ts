import { observable } from "@legendapp/state";
import { beforeEach, expect, mock, test } from "bun:test";

const saved$ = observable<{ abilities?: Record<string, boolean> }>({});
mock.module("@/database/user-preferences/state", () => ({ default: saved$ }));

let access = false;
let answer = true;
const openFileAccessSettings = mock(async () => (access = answer));
mock.module("@/shared/device-files", () => ({
  deviceFiles: {},
  hasFileAccess: () => access,
  openFileAccessSettings,
}));

const { isAbilityOn, setAbility } = await import("@/shared/abilities");

beforeEach(() => {
  saved$.set({});
  access = false;
  answer = true;
  openFileAccessSettings.mockClear();
});

test("tudo começa desligado e fica como a pessoa deixou", async () => {
  for (const ability of ["web", "files", "thinking"] as const) {
    expect(isAbilityOn(ability)).toBe(false);
  }
  expect(await setAbility("web", true)).toBe(true);
  expect(isAbilityOn("web")).toBe(true);
  expect(isAbilityOn("thinking")).toBe(false);
  expect(await setAbility("web", false)).toBe(false);
});

test("ligar os arquivos pede o acesso do Android só quando falta", async () => {
  expect(await setAbility("files", true)).toBe(true);
  await setAbility("files", false);
  await setAbility("files", true);
  expect(openFileAccessSettings).toHaveBeenCalledTimes(1);
});

test("sem o acesso do Android, os arquivos ficam desligados", async () => {
  answer = false;
  expect(await setAbility("files", true)).toBe(false);
  answer = true;
  await setAbility("files", true);
  access = false;
  expect(isAbilityOn("files")).toBe(false);
});
