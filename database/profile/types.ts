/** How the person asked to be spoken to. Never guessed from the name. */
export type Treatment = "feminine" | "masculine" | "neutral";

export type CatSex = "female" | "male";

/** What the person chose for the cat. Without a choice it is the Sombra. */
export interface Cat {
  name?: string;
  sex?: CatSex;
}

export interface Profile {
  name?: string;
  treatment?: Treatment;
  /** What the person does, in their own words. */
  occupation?: string;
  /** What the person wants more of, from the list the app offers. */
  goals?: string[];
  cat?: Cat;
}
