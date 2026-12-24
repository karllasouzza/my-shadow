import { themes } from "@/lib/themes";

export type UserPreferences = {
  theme: keyof typeof themes;
  colorScheme: "light" | "dark" | "system";
  backgroundColor: string;
  /** The voice of the cat in spoken conversations. */
  voice?: "feminina" | "masculina";
  /** The first questions were answered or skipped. The answers are not here. */
  hasBeenWelcomed?: boolean;
  /** Use it through shared/abilities, which also checks the Android access. */
  abilities?: { web?: boolean; files?: boolean; thinking?: boolean };
};
