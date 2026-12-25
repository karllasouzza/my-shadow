/** How the person asked to be spoken to. Never guessed from the name. */
export type Treatment = "feminine" | "masculine" | "neutral";

export type CatSex = "female" | "male";

/** Saved on the phone, so an id never changes. The drawings use the same ids. */
export type CatLook =
  | "preto"
  | "frajola"
  | "cinza"
  | "tigrado"
  | "laranja"
  | "branco"
  | "tricolor"
  | "siames"
  | "pintado"
  | "chocolate";

/** What the person chose for the cat. Without a choice it is the Sombra. */
export interface Cat {
  name?: string;
  sex?: CatSex;
  look?: CatLook;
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
