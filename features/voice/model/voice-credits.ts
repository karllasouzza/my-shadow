export interface VoiceCredit {
  name: string;
  author: string;
  /** What the model does in the app. */
  role: string;
  license: string;
  licenseUrl: string;
}

export const VOICE_CREDITS: readonly VoiceCredit[] = [
  {
    name: "Supertonic 3",
    author: "Supertone Inc.",
    role: "Dá voz à Sombra",
    license: "BigScience Open RAIL-M",
    licenseUrl:
      "https://huggingface.co/supertone-oss-archive/supertonic-3/blob/main/LICENSE",
  },
  {
    name: "Parakeet TDT 0.6B v3",
    author: "NVIDIA",
    role: "Entende o que você fala",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.pt-br",
  },
];

/**
 * The Supertonic license asks the app to pass its rules on to who uses it.
 * This is a summary; the full text is behind the license link.
 */
export const VOICE_RULES: readonly string[] = [
  "Desrespeitar a lei ou prejudicar crianças e adolescentes.",
  "Espalhar mentiras para causar dano, difamar ou assediar alguém.",
  "Expor dados pessoais que possam prejudicar alguém.",
  "Se passar por outra pessoa sem o consentimento dela.",
  "Publicar um áudio sem avisar que a voz foi feita por computador.",
  "Discriminar ou explorar a vulnerabilidade de pessoas ou grupos.",
  "Dar orientação médica ou interpretar exames.",
  "Tomar decisões automáticas que afetem direitos de alguém, ou apoiar processos de justiça, polícia ou imigração.",
];
