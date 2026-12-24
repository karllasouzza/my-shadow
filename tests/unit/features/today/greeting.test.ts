import { greetingForHour } from "@/features/today/greeting";
import { describe, expect, it } from "bun:test";

describe("greetingForHour", () => {
  it.each([
    [4, "Boa noite"],
    [5, "Bom dia"],
    [11, "Bom dia"],
    [12, "Boa tarde"],
    [17, "Boa tarde"],
    [18, "Boa noite"],
    [0, "Boa noite"],
  ])("às %d horas diz %s", (hour, greeting) => {
    expect(greetingForHour(hour)).toBe(greeting);
  });
});
