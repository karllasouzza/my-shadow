import { OPEN_RAIL_M_LICENSE } from "./open-rail-m-license";

const INT8_CHANGE =
  "Arquivos modificados: o app usa uma versão convertida para int8, que ocupa menos espaço.";

export interface VoiceCredit {
  name: string;
  author: string;
  /** What the model does in the app. */
  role: string;
  /** What was changed in the files, which both licenses ask to tell. */
  changes: string;
  license: string;
  /** Opened inside the app when present; the link is only for the others. */
  licenseText?: string;
  licenseUrl: string;
}

export const VOICE_CREDITS: readonly VoiceCredit[] = [
  {
    name: "Supertonic 3",
    author: "Supertone Inc.",
    role: "Dá voz à Sombra",
    changes: INT8_CHANGE,
    license: "BigScience Open RAIL-M",
    licenseText: OPEN_RAIL_M_LICENSE,
    licenseUrl:
      "https://huggingface.co/supertone-oss-archive/supertonic-3/blob/main/LICENSE",
  },
  {
    name: "Parakeet TDT 0.6B v3",
    author: "NVIDIA",
    role: "Entende o que você fala",
    changes: INT8_CHANGE,
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.pt-br",
  },
  {
    name: "FastConformer Hybrid Large PC (português)",
    author: "NVIDIA",
    role: "Entende o que você fala, quando a escuta leve está baixada",
    changes: INT8_CHANGE,
    license: "CC BY-NC 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-nc/4.0/deed.pt-br",
  },
];

/** Shown wherever the voice is downloaded, before the download starts. */
export const VOICE_TERMS_NOTICE =
  "Ao baixar e usar a voz, você concorda em seguir as regras de uso dela.";

/** The license forbids passing generated content off as made by a person. */
export const MACHINE_VOICE_NOTICE =
  "A voz da Sombra é gerada por computador, e o que ela diz é escrito por uma IA, que pode errar.";

/** A summary of Attachment A, in the same order; the license text prevails. */
export const VOICE_RULES: readonly string[] = [
  "Desrespeitar a lei.",
  "Explorar ou prejudicar crianças e adolescentes.",
  "Criar ou espalhar informação falsa para prejudicar alguém.",
  "Criar ou espalhar dados pessoais que possam prejudicar alguém.",
  "Publicar o que ela diz sem avisar que foi gerado por computador.",
  "Difamar, humilhar ou assediar alguém.",
  "Se passar por outra pessoa sem o consentimento dela.",
  "Tomar decisões automáticas que prejudiquem direitos ou criem obrigações.",
  "Prejudicar ou discriminar pessoas pelo comportamento ou pela personalidade.",
  "Explorar a vulnerabilidade de um grupo de modo que cause dano.",
  "Discriminar por características protegidas por lei.",
  "Dar conselho médico ou interpretar resultados médicos.",
  "Apoiar processos de justiça, polícia, imigração ou asilo, como prever crimes.",
];
