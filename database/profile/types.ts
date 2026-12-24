/** How the person asked to be spoken to. Never guessed from the name. */
export type Treatment = "feminine" | "masculine" | "neutral";

export interface Profile {
  name?: string;
  treatment?: Treatment;
  /** What the person does, in their own words. */
  occupation?: string;
  /** What the person wants more of, from the list the app offers. */
  goals?: string[];
}
