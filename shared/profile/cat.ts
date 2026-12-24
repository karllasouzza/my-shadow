import type { Cat, CatSex } from "@/database/profile/types";
import { normalize } from "@/shared/memory/text";
import { getProfile } from "./store";

export const DEFAULT_CAT_NAME = "Sombra";

/** How the app speaks of the cat, with the right article. */
export interface CatWords {
  name: string;
  sex: CatSex;
  /** "a Sombra", "o Tom". */
  the: string;
  /** "da Sombra", "do Tom". */
  of: string;
  /** "um gato preto", "uma gata preta". */
  kind: string;
}

/** "Sombra" is a feminine word even for a male cat. */
export function describeCat({ name, sex }: Cat = {}): CatWords {
  const chosen = name ?? DEFAULT_CAT_NAME;
  const isFeminine =
    sex === "female" || normalize(chosen) === normalize(DEFAULT_CAT_NAME);
  return {
    name: chosen,
    sex: sex ?? "male",
    the: `${isFeminine ? "a" : "o"} ${chosen}`,
    of: `${isFeminine ? "da" : "do"} ${chosen}`,
    kind: sex === "female" ? "uma gata preta" : "um gato preto",
  };
}

/** Reacts to changes when read inside `useValue` or `observer`. */
export const getCat = (): CatWords => describeCat(getProfile().cat);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The app recognizes requests such as "Sombra, pesquisa ...". This lets the
 * person call the cat by the name they chose.
 */
export function calledAsSombra(text: string, name = getCat().name): string {
  if (name === DEFAULT_CAT_NAME) return text;
  const call = new RegExp(
    `^((?:oi|ol[áa]|ei)?[\\s,!]*)${escape(name)}(?![\\p{L}\\p{N}])`,
    "iu",
  );
  return text.replace(call, `$1${DEFAULT_CAT_NAME}`);
}
