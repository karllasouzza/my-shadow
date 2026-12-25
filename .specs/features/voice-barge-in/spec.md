# Interromper a Sombra falando por cima Specification

**Approved**: 2026-12-24 - user: "sim a opção de pauysar e desligar/encerrar"

## Problem Statement

Na conversa por voz, só um botão interrompe a Sombra, porque o microfone fica fechado enquanto ela fala. E o botão "Pensar em voz alta comigo" abre o chat escrito.

## Goals

- [x] Falar por cima da Sombra a faz parar, sem tocar na tela.
- [ ] Nenhuma interrupção causada pela voz dela em 3 minutos de fala, no volume máximo e no usado pela Karlla.
- [ ] O som para em até 500 ms depois que a pessoa começa a falar.

Medido no POCO 22111317PG em 24/12/2026 (`evidence/`): com a fonte `VOICE_COMMUNICATION`, o microfone não ouve a voz da Sombra (nível 0, contra 0,048 sem o cancelamento). Quatro falas da Karlla por cima foram notadas quatro vezes, com níveis de 0,04 a 0,11.

## Out of Scope

| Feature                      | Reason                                                   |
| ---------------------------- | -------------------------------------------------------- |
| iOS                          | A voz funciona só no Android                             |
| Cancelamento de eco próprio  | O do aparelho bastou. Outros aparelhos não foram medidos |
| Reconhecer quem está falando | Outra pessoa ou a televisão também interrompem           |

---

## Assumptions & Open Questions

| Assumption / decision             | Chosen default                                                     | Rationale                                                                              | Confirmed? |
| --------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ---------- |
| Continuar depois de pausar        | A fala segue do mesmo ponto                                        | Karlla: "quando eu palso com ele falando e volto ele não retoma a falar"               | y          |
| Interromper                       | Sem botão: a Sombra para quando ouve a pessoa                      | Karlla: "não tem que ser um botão e sim interromper se ouvir o usuário falar por cima" | y          |
| Botões enquanto ela fala ou pensa | "Pausar", que para a conversa até a pessoa continuar, e "Encerrar" | Karlla: "sim a opção de pauysar e desligar/encerrar"                                   | y          |
| Barulho ou "aham"                 | A Sombra se cala, e retoma de onde parou se não entender um pedido | Parar de vez a cada barulho perderia a resposta                                        | y          |
| Aparelho sem cancelamento de eco  | Continua com o botão "Interromper"                                 | Sem o cancelamento ela se interromperia sozinha                                        | y          |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Interromper falando ⭐ MVP

**User Story**: Como Karlla, quero falar por cima da Sombra para ela parar e me ouvir.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. INT-01: WHILE a Sombra pensa ou fala the app SHALL manter o microfone aberto, com o cancelamento de eco do Android.
2. INT-02: WHEN a pessoa fala por pelo menos 200 ms enquanto a Sombra fala THEN o app SHALL silenciar a voz dela em até 500 ms do começo da fala.
3. INT-03: WHEN o app entende na fala da pessoa alguma palavra além de "aham", "uhum", "hum", "ah" e "hã" THEN o app SHALL cancelar o resto da resposta.
4. INT-04: WHEN a resposta é cancelada pela fala THEN o app SHALL responder ao que a pessoa disse, incluindo as primeiras palavras.
5. INT-05: IF o som era barulho ou só uma dessas palavras THEN o app SHALL retomar a voz do ponto em que parou.
6. INT-06: WHILE a Sombra pensa ou fala the app SHALL ignorar o limite de 3 minutos de silêncio (VOZ-76).
7. INT-07: WHILE a Sombra pensa ou fala the app SHALL mostrar o botão "Pausar" no lugar de "Interromper".
8. INT-08: IF o aparelho não tem cancelamento de eco THEN o app SHALL fechar o microfone enquanto a Sombra fala e manter o botão "Interromper".
9. INT-09: WHEN a conversa é pausada ou a tela fecha THEN o app SHALL fechar o microfone.
10. INT-11: WHEN a pessoa toca em "Encerrar", ao lado de "Pausar", THEN o app SHALL parar a voz e a escuta e abrir a conversa por escrito.
11. INT-12: WHEN a pessoa toca no botão do microfone, no centro, THEN o app SHALL parar de gravar, sem parar a Sombra, e entender o que já tinha sido dito.
12. INT-13: WHEN a pessoa toca no botão de novo THEN o app SHALL voltar a ouvir, na mesma conversa.
13. INT-14: WHEN a pessoa toca em "Continuar" depois de pausar a Sombra no meio de uma fala THEN o app SHALL seguir a fala do mesmo ponto.
14. INT-15: WHEN a pessoa pede só uma pausa, como "pausa" ou "espera um pouco", THEN o app SHALL pausar no mesmo ponto, sem gerar uma resposta.
15. INT-16: WHEN a pessoa volta a falar em até 2 s, antes de a resposta começar, THEN o app SHALL juntar as duas partes em um pedido só.
16. INT-17: WHEN o pedido de pesquisa ainda não diz o quê THEN o app SHALL esperar 1,2 s de silêncio, e não 0,7 s, e juntar o que a pessoa disser depois.
17. INT-18: WHEN a gravação tira o eco, e a voz da pessoa chega mais baixa, THEN o app SHALL notar a fala desde o começo e não a dar por encerrada no meio.

**Independent Test**: Pedir uma história por voz, falar por cima e ouvir a resposta ao que foi dito.

### P1: Abrir direto na voz

**User Story**: Como Karlla, quero que "Pensar em voz alta comigo" comece a conversa por voz.

**Why P1**: O botão fala em voz alta e abre um chat escrito.

**Acceptance Criteria**:

1. INT-10: WHEN a pessoa toca em "Pensar em voz alta comigo" THEN o app SHALL abrir a tela da conversa por voz.

**Independent Test**: Tocar no botão, no Espelho.

## Edge Cases

- WHEN a pessoa fala enquanto a Sombra ainda pensa THEN o app SHALL cancelar a resposta pela mesma regra (INT-03).
- WHEN a Sombra diz a pergunta do widget ao abrir a tela THEN o app SHALL aceitar a interrupção também nessa frase.

## Requirement Traceability

| ID     | Story               | Status  |
| ------ | ------------------- | ------- |
| INT-01 | Interromper falando | Pending |
| INT-02 | Interromper falando | Pending |
| INT-03 | Interromper falando | Pending |
| INT-04 | Interromper falando | Pending |
| INT-05 | Interromper falando | Pending |
| INT-06 | Interromper falando | Pending |
| INT-07 | Interromper falando | Pending |
| INT-08 | Interromper falando | Pending |
| INT-09 | Interromper falando | Pending |
| INT-11 | Interromper falando | Pending |
| INT-12 | Interromper falando | Pending |
| INT-13 | Interromper falando | Pending |
| INT-14 | Interromper falando | Pending |
| INT-15 | Interromper falando | Pending |
| INT-16 | Interromper falando | Pending |
| INT-17 | Interromper falando | Pending |
| INT-18 | Interromper falando | Pending |
| INT-10 | Abrir direto na voz | Pending |

## Success Criteria

- [ ] No celular, com a voz da Karlla: interrompe em 9 de cada 10 falas por cima.
- [ ] O tempo até a primeira fala não piora mais de 10% contra a medição anterior, na mesma temperatura.

## Checks

**Build**: `npx tsc --noEmit`
**Run voz**: `env -u CLAUDECODE bun test --isolate tests/unit/features/voice`

**C1** - O microfone fica aberto, com cancelamento de eco, enquanto ela fala (INT-01)
Proof: run voz | (pass) microphone > usa a gravação com cancelamento de eco quando pedida (INT-01)

**C2** - A voz cala quando alguém fala (INT-02)
Proof: run voz | (pass) falar por cima da Sombra > silencia ao ouvir uma voz, antes de entender (INT-02)

**C3** - Uma palavra de verdade cancela a resposta (INT-03)
Proof: run voz | (pass) falar por cima da Sombra > cancela assim que entende uma palavra, sem esperar o fim (INT-03)

**C4** - Ela responde ao que foi dito por cima (INT-04)
Proof: run voz | (pass) falar por cima da Sombra > cancela e responde ao que a pessoa disse (INT-03, INT-04)

**C5** - Um barulho não cancela, e ela retoma (INT-05)
Proof: run voz | (pass) falar por cima da Sombra > retoma quando era um ruído de máquina (INT-05)

**C6** - O silêncio não conta enquanto ela fala (INT-06)
Proof: run voz | (pass) microphone > continua ouvindo, por mais longo que seja o silêncio (INT-06)

**C7** - A tela mostra Pausar (INT-07)
Proof: run voz | (pass) voice-screens > troca Interromper por Pausar onde dá para falar por cima (INT-07, INT-08)

**C8** - Sem cancelamento de eco, o microfone fecha enquanto ela fala (INT-08)
Proof: run voz | (pass) falar por cima da Sombra > sem cancelamento de eco, só ouve depois que ela termina (INT-08)

**C9** - O microfone fecha com a conversa (INT-09)
Proof: run voz | (pass) microphone > fecha quando a conversa para enquanto ele abre (INT-09)

**C10** - O botão do Espelho abre a voz (INT-10)
Proof: run voz | (pass) voice-screens > abre a voz em Pensar em voz alta comigo (INT-10)

**C11** - Encerrar fica ao lado de Pausar (INT-11)
Proof: run voz | (pass) voice-screens > encerra ao lado de pausar (INT-11)

**C12** - Desligado, o microfone para de gravar (INT-12)
Proof: run voz | (pass) microphone > desligado pela pessoa > não fica gravando quando é desligado enquanto abre (INT-12)

**C13** - Ligado de novo, a mesma conversa segue (INT-13)
Proof: run voz | (pass) microphone > desligado pela pessoa > para de gravar e volta na mesma escuta (INT-12, INT-13)

**C14** - Continuar segue a fala do mesmo ponto (INT-14)
Proof: run voz | (pass) falar por cima da Sombra > continua a fala do mesmo ponto depois de pausar (INT-14)

**C15** - Pedir uma pausa por voz pausa no mesmo ponto (INT-15)
Proof: run voz | (pass) falar por cima da Sombra > pausa no mesmo ponto quando a pessoa pede (INT-15)

**C16** - Quem continua a frase antes da resposta faz um pedido só (INT-16)
Proof: run voz | (pass) falar por cima da Sombra > junta o que a pessoa diz antes de a resposta começar

**C17** - A pesquisa incompleta recebe o que faltava (INT-17)
Proof: run voz | (pass) falar por cima da Sombra > junta o que faltava em um pedido incompleto

**C18** - Uma voz baixa é ouvida inteira (INT-18)
Proof: run voz | (pass) ouve inteira uma voz baixa, como a da gravação sem eco
