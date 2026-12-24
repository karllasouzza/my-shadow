import { themes } from "@/lib/themes";

export type UserPreferences = {
  theme: keyof typeof themes;
  colorScheme: "light" | "dark" | "system";
  backgroundColor: string;
  /** The voice of the cat in spoken conversations. */
  voice?: "feminina" | "masculina";
};
