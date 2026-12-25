import type { CatLook, CatSex } from "@/database/profile/types";

export const DEFAULT_LOOK: CatLook = "preto";

/** What the cat may look like, in the order the app offers. */
export const LOOKS: Record<CatLook, Record<CatSex, string>> = {
  preto: { male: "preto", female: "preta" },
  frajola: { male: "frajola", female: "frajola" },
  cinza: { male: "cinza", female: "cinza" },
  tigrado: { male: "tigrado", female: "tigrada" },
  laranja: { male: "laranja", female: "laranja" },
  branco: { male: "branco", female: "branca" },
  tricolor: { male: "tricolor", female: "tricolor" },
  siames: { male: "siamês", female: "siamesa" },
  pintado: { male: "pintado", female: "pintada" },
  chocolate: { male: "chocolate", female: "chocolate" },
};

export const LOOK_IDS = Object.keys(LOOKS) as CatLook[];
