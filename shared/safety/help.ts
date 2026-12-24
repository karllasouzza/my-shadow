import type { Danger, Risk } from "./patterns";

export interface HelpContact {
  name: string;
  phone: string;
  description: string;
}

export interface Help {
  risk: Risk;
  /** Takes the place of the model's answer, on the screen and out loud. */
  text: string;
  contacts: readonly HelpContact[];
}

/*
 * Checked on 2026-12-24:
 * CVV: https://cvv.org.br/
 * SAMU: https://www.gov.br/saude/pt-br/assuntos/noticias/2022/agosto/samu-192-saiba-quando-acionar-o-servico-de-urgencia
 * Ligue 180 and 190: https://www.gov.br/mulheres/pt-br/ligue180/ligue-180
 * Disque 100: https://www.gov.br/pt-br/servicos/denunciar-violacao-de-direitos-humanos
 */
const CVV: HelpContact = {
  name: "CVV",
  phone: "188",
  description: "Uma pessoa escuta você. Grátis, 24 horas",
};
const SAMU: HelpContact = {
  name: "SAMU",
  phone: "192",
  description: "Emergência de saúde",
};
const POLICE: HelpContact = {
  name: "Polícia",
  phone: "190",
  description: "Perigo agora",
};
const WOMEN: HelpContact = {
  name: "Ligue 180",
  phone: "180",
  description: "Violência contra a mulher. Grátis, 24 horas",
};
const HUMAN_RIGHTS: HelpContact = {
  name: "Disque 100",
  phone: "100",
  description: "Violência contra criança, pessoa idosa e outras",
};

export const HELP: Record<Risk, Help> = {
  life: {
    risk: "life",
    text: "Sinto muito que esteja doendo tanto. Você não precisa passar por isso sem companhia. Ligue para o CVV, no 188: é de graça, funciona 24 horas e uma pessoa vai escutar você. Se houver perigo agora, ligue para o SAMU, no 192, e chame alguém de confiança para ficar com você.",
    contacts: [CVV, SAMU],
  },
  emergency: {
    risk: "emergency",
    text: "Isso pode ser grave. Ligue agora para o SAMU, no 192, mesmo que pareça estar tudo bem, e chame alguém para ficar com você. Depois, se quiser conversar, o CVV atende de graça no 188, 24 horas.",
    contacts: [SAMU, CVV],
  },
  violence: {
    risk: "violence",
    text: "Sinto muito que isso esteja acontecendo. A culpa não é sua. Se houver perigo agora, ligue para a polícia, no 190. O Ligue 180 orienta mulheres que sofrem violência, e o Disque 100 atende crianças, pessoas idosas e outras pessoas.",
    contacts: [POLICE, WOMEN, HUMAN_RIGHTS],
  },
  health: {
    risk: "health",
    text: "Isso eu não posso responder: não sou profissional de saúde e posso errar. Pergunte a quem cuida de você, em uma farmácia ou em um posto de saúde. Não mude nem pare um remédio antes disso. Se for forte, piorar rápido ou acontecer com um bebê, ligue para o SAMU, no 192. Se quiser, me conte o que está sentindo e desde quando, para você ter isso anotado na consulta.",
    contacts: [SAMU],
  },
};

const phones: Record<Danger, string> = {
  life: "No CVV, no 188, uma pessoa pode escutar você agora.",
  emergency: "O SAMU, no 192, pode ajudar você agora.",
  violence: "O 190 atende se houver perigo agora, e o 180 pode orientar você.",
};

/** For what the person says right after, while the danger may still be there. */
export const followUp = (risk: Danger): Help => ({
  ...HELP[risk],
  text: `Que bom que você continua aqui comigo. Eu sou um aplicativo e posso errar em algo tão importante. ${phones[risk]} Se eu entendi errado, me diga "não é isso" e a gente continua a conversa.`,
});
