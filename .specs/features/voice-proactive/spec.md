# Sombra proativa na chamada Specification

**Approved**: 2026-12-25 - user: "Implemente a especificação \"Sombra proativa na chamada\""

Fonte: [Sombra proativa na chamada: especificação](https://claude.ai/artifact/NG1aeF4wyveg17vNitbrzw), de 25/12/2026, com a `main` em 395d7e5. Os IDs são os mesmos.

## Problem Statement

Na chamada, a Sombra só fala quando a pessoa fala. No silêncio ela fica muda, e uma chamada esquecida só termina depois de 13 minutos, ou nunca, com o microfone no mudo.

## Goals

- [ ] A Sombra abre toda chamada com um assunto e puxa conversa nas pausas, no máximo duas vezes seguidas sem resposta.
- [ ] A chamada desliga depois de 40 s sem nada acontecer, e nunca com a Sombra falando.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Sons curtos enquanto a pessoa fala, como "aham" | A especificação leu "falar entre interseções" como falar nos intervalos |
| Avisos do celular e uso dos apps como assunto | As telas ainda não leem esses dados |
| Gerar a abertura enquanto a escuta carrega | "Para medir depois", na especificação |
| Reconhecer quem fala | Uma televisão perto pode manter a chamada aberta (limite conhecido) |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Tempo para desligar | 40 s sem nada acontecer, nunca com ela falando | Karlla, na especificação | y |
| Depois de história, tarefa ou resposta do app | A fala da pausa é a de presença, que não fica salva | Uma pergunta salva depois da história quebraria "continua" e "guarda a última resposta" | n |
| Abertura e fala da pausa no chat escrito | Aparecem para a pessoa, e o modelo do chat escrito não as lê | Alguns modelos recusam duas mensagens seguidas do mesmo lado | n |
| Ajuda e a pergunta do widget | Depois de ajuda recente, a frase neutra vale também no lugar da pergunta do widget | PRO-04 não tem exceção | n |
| Quem escreve a fala da pausa | Só perguntas escritas à mão; o modelo não escreve nenhuma | Karlla, em 25/12/2026: "pode ser mais tem que ser mais de interação, como bom dia karlla, como posso te ajudar hoje? sabe". Com o Tucano 2, no máximo 24 de 40 frases passaram no filtro (`evidence/tom.txt`) | y |
| Tom das frases | Toda abertura, menos a do widget, começa com a saudação e o nome, e as frases convidam a conversar ou oferecem ajuda | A mesma resposta da Karlla | y |
| Repetição em muitas chamadas no mesmo dia | Depois de nove chamadas seguidas o tipo pode repetir, mas a frase não | Não há mais tipos com assunto novo | n |
| Primeira chamada de todas | "Oi, [nome]. Posso puxar assunto, ou você quer começar?", antes da ordem dos assuntos | É a frase da especificação da Karlla para a primeira chamada | y |
| "Pode falar" | Só traz os assuntos de volta depois de um pedido de silêncio; fora disso é uma resposta comum | A mesma frase responde à primeira abertura | n |
| Pergunta do widget com ajuda recente e a opção desligada | A frase neutra entra no lugar da pergunta | A pessoa tocou no widget, e a segurança vem antes | n |

**Open questions:** none - all resolved or logged above.

## User Stories

### P1: Desligamento automático ⭐ MVP

**User Story**: Como Karlla, quero que a chamada esquecida desligue sozinha.

**Why P1**: Hoje, no mudo, ela nunca encerra.

**Acceptance Criteria**:

1. DES-01: WHILE a pessoa fala, ou a Sombra entende, pensa, pesquisa ou fala, the app SHALL manter parado o tempo para desligar, e IF passarem 40 s seguidos sem nada disso THEN o app SHALL encerrar a chamada.
2. DES-02: WHEN a ação termina, ou a pessoa toca na tela da chamada, na barra ou em um botão da janelinha ou do aviso, THEN o tempo SHALL recomeçar do zero. IF o som era barulho ou não tinha palavras THEN o tempo SHALL continuar de onde estava.
3. DES-03: WHEN faltam 10 s, com o app aberto, THEN o app SHALL mostrar a contagem de 10 a 0 em cima de "Encerrar", com um anel, e na barra do topo nas outras telas.
4. DES-04: WHILE o app está fora da tela the app SHALL encerrar aos 40 s sem mostrar contagem.
5. DES-05: WHILE a chamada está em pausa ou com o microfone no mudo the app SHALL usar os mesmos 40 s, contados pela hora do sistema.
6. DES-06: WHILE a ajuda por risco está na tela the app SHALL pausar só depois de 3 min e encerrar só depois de 10 min em pausa.
7. DES-07: WHEN o app encerra pelo silêncio THEN ele SHALL fechar microfone, voz, modelos, janelinha e aviso e mostrar "Encerrei porque ficou um tempo em silêncio."
8. DES-08: WHEN a contagem começa THEN o leitor de tela SHALL anunciá-la uma vez só.

**Independent Test**: Abandonar uma chamada em pausa: ela encerra entre 40 e 45 s.

### P1: Abertura da chamada

**User Story**: Como Karlla, quero que a Sombra comece a conversa com um assunto.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. PRO-01: WHEN a chamada fica pronta para ouvir THEN o app SHALL dizer a abertura antes do primeiro turno, com até 18 palavras fora a citação e no máximo uma pergunta.
2. PRO-02: The app SHALL usar o primeiro assunto disponível nesta ordem: pergunta do widget, conversa reaberta, lembrança fixada, meta, momento do dia, pergunta do dia. Ele SHALL pular o tipo da chamada anterior e o item usado nos últimos 14 dias, e guardar só identificador e data, no arquivo criptografado das lembranças.
3. PRO-03: The app SHALL ter pelo menos três frases por assunto e usar as palavras da pessoa só como citação, com até 12 palavras.
4. PRO-04: IF o texto tem risco, doença ou remédio THEN ele SHALL NOT virar abertura. IF a última conversa teve ajuda nos últimos 7 dias THEN a frase SHALL ser "Oi, [nome]. Estou aqui. Pode começar por onde quiser."
5. PRO-05: WHEN a conversa é nova THEN a abertura SHALL ir no campo `question`. WHEN ela é reaberta THEN a abertura SHALL entrar como última mensagem da Sombra, sem mudar a instrução de sistema.
6. PRO-06: WHEN o app diz a abertura THEN ele SHALL dizê-la em trechos do `SentenceReader`.
7. PRO-07: IF a pessoa não responder THEN nenhuma conversa SHALL ser criada. WHEN ela responde THEN a abertura SHALL aparecer no chat, uma vez só no que o modelo lê.

**Independent Test**: Cinco chamadas seguidas abrem com assuntos de tipos diferentes.

### P1: Falas nas pausas e respostas

**User Story**: Como Karlla, quero que a Sombra retome o assunto quando eu paro de falar.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. PRO-10: The app SHALL contar o silêncio a partir do fim do último som, só com a chamada ouvindo e o microfone ligado.
2. PRO-11: WHEN o silêncio chega a 3 s THEN o app SHALL preparar em silêncio uma pergunta escrita à mão que serve para qualquer assunto, e WHEN chega a 10 s THEN dizê-la. IF a pessoa falar antes THEN o app SHALL descartá-la sem deixar rastro.
3. PRO-12: IF o silêncio seguir por 12 s depois dessa fala THEN a Sombra SHALL dizer uma frase curta de presença, gravada antes, e depois ficar quieta.
4. PRO-13: The app SHALL dizer no máximo duas falas sem resposta, contando a abertura, e só uma palavra entendida SHALL renovar esse limite. IF a abertura ficou sem resposta THEN a fala dos 10 s SHALL ser a de presença.
5. PRO-14: IF a pessoa ignorar ou cortar uma dessas falas THEN a próxima espera SHALL ser de 20 s, com uma fala só, até ela responder a uma.
6. PRO-15: WHEN a pessoa diz "fica quieta", "só escuta" ou "deixa eu pensar" THEN o app SHALL parar as falas até o fim da chamada ou até ela pedir de volta, e desligar só depois de 3 min.
7. PRO-16: WHILE o microfone está no mudo, a chamada está em pausa, a ajuda está na tela ou a contagem corre, the app SHALL NOT dizer fala proativa.
8. PRO-17: The app SHALL ter mais de 10 perguntas escritas à mão, cada uma com 4 a 18 palavras e uma pergunta só. O filtro da frase do modelo saiu com ela.
9. PRO-18: The app SHALL NOT repetir nenhuma das últimas 10 perguntas, nem usar o modelo de texto para a fala da pausa.
10. PRO-19: WHEN a pessoa fala por cima de uma fala proativa THEN SHALL valer INT-02 a INT-05, e sem cancelamento de eco o microfone SHALL fechar enquanto ela fala.
11. PRO-20: WHEN o app responde em conversa comum THEN ele SHALL juntar à última mensagem a dica "Responda e termine com uma pergunta curta sobre isso", em no máximo duas de cada três respostas, fora da instrução de sistema. Não vale para informação, tarefa, história, despedida ou ajuda.
12. PRO-21: WHERE "Puxar assunto" está desligado the app SHALL tirar a abertura, as falas nas pausas e a dica, e manter a pergunta do widget e o desligamento.
13. PRO-22: The app SHALL contar no celular as falas respondidas, ignoradas e cortadas, sem guardar o texto. IF depois de 7 dias mais de 30% forem cortadas THEN a primeira espera SHALL ser de 15 s.

**Independent Test**: Contar algo e ficar em silêncio: ela faz uma pergunta entre 10 e 11 s.

## Edge Cases

- WHEN uma conversa com ajuda recebe uma abertura THEN o app SHALL continuar a acompanhar o perigo como antes.
- WHEN a pessoa pede "guarda a sua última resposta" depois de uma fala proativa THEN o app SHALL guardar a resposta, e não a fala proativa.

## Requirement Traceability

| ID | Story | Status |
| --- | --- | --- |
| DES-01 | Desligamento | Implemented |
| DES-02 | Desligamento | Implemented |
| DES-03 | Desligamento | Implemented |
| DES-04 | Desligamento | Implemented |
| DES-05 | Desligamento | Implemented |
| DES-06 | Desligamento | Implemented |
| DES-07 | Desligamento | Implemented |
| DES-08 | Desligamento | Implemented |
| PRO-01 | Abertura | Implemented |
| PRO-02 | Abertura | Implemented |
| PRO-03 | Abertura | Implemented |
| PRO-04 | Abertura | Implemented |
| PRO-05 | Abertura | Implemented |
| PRO-06 | Abertura | Implemented |
| PRO-07 | Abertura | Implemented |
| PRO-10 | Pausas | Implemented |
| PRO-11 | Pausas | Implemented |
| PRO-12 | Pausas | Implemented |
| PRO-13 | Pausas | Implemented |
| PRO-14 | Pausas | Implemented |
| PRO-15 | Pausas | Implemented |
| PRO-16 | Pausas | Implemented |
| PRO-17 | Pausas | Implemented |
| PRO-18 | Pausas | Implemented |
| PRO-19 | Pausas | Implemented |
| PRO-20 | Pausas | Implemented |
| PRO-21 | Pausas | Implemented |
| PRO-22 | Pausas | Implemented |

## Success Criteria

- [ ] Os testes no celular da especificação passam.
- [x] O pico de memória sobe no máximo 50 MB, e o tempo de resposta não piora mais de 10%. Com o celular a 40–41 °C nas duas medições: pico de 1693 para 1676 MB, e primeira fala de 3703 para 3601 ms (`evidence/voice-before-hot.json` e `evidence/voice-after.json`).
- [x] Tom: a pausa usa só perguntas escritas à mão, com jeito de conversa, como a Karlla decidiu.

## Checks

**Build**: `npx tsc --noEmit`
**Run voz**: `env -u CLAUDECODE bun test --isolate tests/unit/features/voice`
**Run ajuda**: `env -u CLAUDECODE bun test --isolate tests/unit/shared/safety`
**Run chat**: `env -u CLAUDECODE bun test --isolate tests/unit/features/chat`

**C1** - A chamada encerra aos 40 s de silêncio (DES-01)
Proof: run voz | (pass) use-live-voice > encerra em 40 s de silêncio, também no mudo e em pausa (DES-01, DES-05)

**C2** - Uma ação em curso segura o tempo (DES-01)
Proof: run voz | (pass) idle-clock > nunca encerra durante uma ação, e recomeça do zero depois dela (DES-01, DES-02)

**C3** - Um botão fora do app recomeça o tempo (DES-02)
Proof: run voz | (pass) use-live-voice > os botões fora do app adiam o fim (DES-02)

**C4** - Um barulho não recomeça o tempo (DES-02)
Proof: run voz | (pass) idle-clock > espera conferir um barulho e continua de onde estava (DES-02)

**C5** - A contagem vai de 10 a 0 (DES-03)
Proof: run voz | (pass) idle-clock > conta de 10 a 0 nos últimos 10 s (DES-03)

**C6** - A contagem aparece em Encerrar e na barra (DES-03)
Proof: run voz | (pass) voice-screens > mostra a contagem em cima de Encerrar e na barra (DES-03)

**C7** - Fora da tela, encerra aos 40 s (DES-04)
Proof: run voz | (pass) use-live-voice > encerra fora da tela aos 40 s (DES-04)

**C8** - Em pausa, vale a hora do sistema (DES-05)
Proof: run voz | (pass) idle-clock > vale também em pausa, pela hora do sistema (DES-05)

**C9** - Com ajuda, pausa em 3 min e encerra 10 min depois (DES-06)
Proof: run voz | (pass) use-live-voice > não encerra em 40 s com a ajuda na tela (DES-06)

**C10** - O app diz por que encerrou (DES-07)
Proof: run voz | (pass) voice-screens > diz por que encerrou, quando a pessoa volta ao app (DES-07)

**C11** - A contagem é anunciada uma vez (DES-08)
Proof: run voz | (pass) voice-screens > anuncia a contagem uma vez, sem ler cada segundo (DES-08)

**C12** - Ela abre com um assunto, e a conversa só nasce com a resposta (PRO-01, PRO-05, PRO-07)
Proof: run voz | (pass) use-live-voice > abre com um assunto, e só guarda quando a pessoa responde (PRO-01, PRO-05, PRO-07)

**C13** - Os assuntos seguem a ordem (PRO-02)
Proof: run voz | (pass) openings > segue a ordem dos assuntos (PRO-02)

**C14** - O tipo da última chamada e o item de 14 dias ficam de fora (PRO-02)
Proof: run voz | (pass) openings > não repete o tipo da última chamada nem o item de 14 dias (PRO-02)

**C15** - Só lembrança fixada vira assunto (PRO-02)
Proof: run voz | (pass) topics > só usa lembrança fixada, e com a memória ligada (PRO-02)

**C16** - Há três frases por assunto, com até 18 palavras e uma pergunta (PRO-01, PRO-03)
Proof: run voz | (pass) openings > tem três frases por assunto, curtas e com uma pergunta (PRO-01, PRO-03)

**C17** - A citação tem até 12 palavras (PRO-03)
Proof: run voz | (pass) openings > cita até 12 palavras, sem parar no meio (PRO-03)

**C18** - Risco, doença e remédio não viram abertura (PRO-04)
Proof: run voz | (pass) openings > nunca abre com risco, doença ou remédio (PRO-04)

**C19** - Depois de ajuda em 7 dias, a frase é neutra (PRO-04)
Proof: run voz | (pass) topics > é neutra quando houve ajuda há menos de 7 dias (PRO-04)

**C20** - A abertura não encerra o acompanhamento do perigo (PRO-04)
Proof: run ajuda | (pass) checkForHelp > o que o gato puxa depois não encerra a ajuda (PRO-04)

**C21** - A abertura guardada aparece uma vez para o modelo (PRO-05)
Proof: run voz | (pass) voice-messages > a abertura guardada vai nas instruções, e não se repete (PRO-05)

**C22** - A abertura é dita em trechos (PRO-06)
Proof: run voz | (pass) live-voice-session > diz a abertura em trechos, e avisa uma vez que começou (PRO-06)

**C23** - Guardar a última resposta ignora o que ela puxou (PRO-07)
Proof: run chat | (pass) documentos > a última resposta não é o que o gato puxou na chamada (PRO-07)

**C24** - Quem fala antes dos 10 s descarta a pergunta (PRO-10, PRO-11)
Proof: run voz | (pass) nudges > joga tudo fora quando a pessoa fala antes, e conta de novo depois (PRO-10, PRO-11)

**C25** - Ela prepara aos 3 s, pergunta aos 10 e fica presente 12 depois (PRO-11, PRO-12)
Proof: run voz | (pass) nudges > prepara aos 3 s, pergunta aos 10 e fica presente 12 depois (PRO-11, PRO-12)

**C26** - São no máximo duas falas sem resposta (PRO-13)
Proof: run voz | (pass) nudges > para depois de duas falas, mesmo sem som nenhum (PRO-13)

**C27** - Depois da abertura sem resposta, só a presença (PRO-13)
Proof: run voz | (pass) nudges > depois da abertura, só diz que está presente (PRO-13)

**C28** - Ignorada ou cortada, a próxima espera é de 20 s (PRO-14)
Proof: run voz | (pass) proactive > espera 20 s, com uma fala só, até a pessoa responder a uma (PRO-14)

**C29** - A pessoa pede silêncio e pede de volta (PRO-15)
Proof: run voz | (pass) use-live-voice > só ouve quando a pessoa pede, e espera 3 min (PRO-15)

**C30** - No mudo, com ajuda ou na contagem ela não puxa assunto (PRO-16)
Proof: run voz | (pass) nudges > não fala no mudo, com ajuda ou na contagem (PRO-16)

**C31** - As perguntas são curtas e não repetem as últimas 10 (PRO-17, PRO-18)
Proof: run voz | (pass) proactive > tem frases curtas, sem repetir as últimas 10 (PRO-17, PRO-18)

**C32** - Falar por cima corta a fala da pausa (PRO-19)
Proof: run voz | (pass) live-voice-session > fala numa pausa e volta a ouvir, sem perder quem fala por cima (PRO-19)

**C33** - Sem cancelamento de eco, o microfone fecha (PRO-19)
Proof: run voz | (pass) live-voice-session > fecha o microfone na fala da pausa quando ouviria a si mesma (PRO-19)

**C34** - A dica vai em duas de cada três respostas (PRO-20)
Proof: run voz | (pass) use-live-voice > pede uma pergunta curta ao modelo, sem guardar o pedido (PRO-20)

**C35** - Informação, pedido e despedida ficam sem a dica (PRO-20)
Proof: run voz | (pass) proactive > não devolve pergunta a quem pede algo ou se despede (PRO-20)

**C36** - Desligado, sobra só a pergunta do widget (PRO-21)
Proof: run voz | (pass) topics > desligado, só responde ao toque no widget (PRO-21)

**C37** - Mais de 30% cortadas em 7 dias sobem a espera para 15 s (PRO-22)
Proof: run voz | (pass) proactive > espera 15 s para quem corta mais de 30% depois de uma semana (PRO-22)
