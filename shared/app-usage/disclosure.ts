/**
 * O que a Play Store exige mostrar antes de abrir a configuração de
 * acessibilidade: o que é lido, para quê, e um aceite explícito, em uma tela só
 * disto. A tela pode mudar a forma, mas não omitir nenhum destes pontos.
 *
 * https://support.google.com/googleplay/android-developer/answer/10964491
 */
export const scrollDisclosure = {
  title: "Perceber a rolagem sem fim",
  intro:
    "Para avisar quando a rolagem se alonga, a Sombra usa o serviço de acessibilidade do Android.",
  reads: [
    "Quando você rola a tela, só nos apps que você escolher.",
    "O formato e o nome técnico da lista que está rolando, e se há um campo de texto na tela, para separar o feed das conversas.",
  ],
  neverKeeps:
    "A Sombra não guarda textos, mensagens, senhas nem imagens da tela.",
  use: "Isso serve para contar o tempo de rolagem, avisar você e mostrar esse tempo no Espelho.",
  sharing:
    "Tudo fica cifrado neste celular. Nada é enviado nem entra no backup.",
  accept: "Aceito e quero ligar",
  decline: "Agora não",
} as const;
