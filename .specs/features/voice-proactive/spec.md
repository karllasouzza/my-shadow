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
2. PRO-11: WHEN o silêncio chega a 3 s THEN o app SHALL preparar em silêncio uma frase sobre a última fala da pessoa, e WHEN chega a 10 s THEN dizê-la. IF a pessoa falar antes THEN o app SHALL descartá-la sem deixar rastro.
3. PRO-12: IF o silêncio seguir por 12 s depois dessa fala THEN a Sombra SHALL dizer uma frase curta de presença, gravada antes, e depois ficar quieta.
4. PRO-13: The app SHALL dizer no máximo duas falas sem resposta, contando a abertura, e só uma palavra entendida SHALL renovar esse limite. IF a abertura ficou sem resposta THEN a fala dos 10 s SHALL ser a de presença.
5. PRO-14: IF a pessoa ignorar ou cortar uma dessas falas THEN a próxima espera SHALL ser de 20 s, com uma fala só, até ela responder a uma.
6. PRO-15: WHEN a pessoa diz "fica quieta", "só escuta" ou "deixa eu pensar" THEN o app SHALL parar as falas até o fim da chamada ou até ela pedir de volta, e desligar só depois de 3 min.
7. PRO-16: WHILE o microfone está no mudo, a chamada está em pausa, a ajuda está na tela ou a contagem corre, the app SHALL NOT dizer fala proativa.
8. PRO-17: The app SHALL dizer a frase do modelo só se ela tiver de 4 a 18 palavras, no máximo uma pergunta e uma palavra importante da última fala, não se parecer com as últimas 10, não interpretar, não citar saúde, não parabenizar por dias seguidos e não cobrar presença.
9. PRO-18: IF a frase não passar, ou houver menos de 400 MB livres, THEN o app SHALL dizer uma pergunta escrita à mão, sem nova tentativa.
10. PRO-19: WHEN a pessoa fala por cima de uma fala proativa THEN SHALL valer INT-02 a INT-05, e sem cancelamento de eco o microfone SHALL fechar enquanto ela fala.
11. PRO-20: WHEN o app responde em conversa comum THEN ele SHALL juntar à última mensagem a dica "Responda e termine com uma pergunta curta sobre isso", em no máximo duas de cada três respostas, fora da instrução de sistema. Não vale para informação, tarefa, história, despedida ou ajuda.
12. PRO-21: WHERE "Puxar assunto" está desligado the app SHALL tirar a abertura, as falas nas pausas e a dica, e manter a pergunta do widget e o desligamento.
13. PRO-22: The app SHALL contar no celular as falas respondidas, ignoradas e cortadas, sem guardar o texto. IF depois de 7 dias mais de 30% forem cortadas THEN a primeira espera SHALL ser de 15 s.

**Independent Test**: Contar algo e ficar em silêncio: ela fala entre 10 e 11 s, sobre o que foi dito.

## Edge Cases

- WHEN uma conversa com ajuda recebe uma abertura THEN o app SHALL continuar a acompanhar o perigo como antes.
- WHEN a pessoa pede "guarda a sua última resposta" depois de uma fala proativa THEN o app SHALL guardar a resposta, e não a fala proativa.

## Requirement Traceability

| ID | Story | Status |
| --- | --- | --- |
| DES-01 | Desligamento | Pending |
| DES-02 | Desligamento | Pending |
| DES-03 | Desligamento | Pending |
| DES-04 | Desligamento | Pending |
| DES-05 | Desligamento | Pending |
| DES-06 | Desligamento | Pending |
| DES-07 | Desligamento | Pending |
| DES-08 | Desligamento | Pending |
| PRO-01 | Abertura | Pending |
| PRO-02 | Abertura | Pending |
| PRO-03 | Abertura | Pending |
| PRO-04 | Abertura | Pending |
| PRO-05 | Abertura | Pending |
| PRO-06 | Abertura | Pending |
| PRO-07 | Abertura | Pending |
| PRO-10 | Pausas | Pending |
| PRO-11 | Pausas | Pending |
| PRO-12 | Pausas | Pending |
| PRO-13 | Pausas | Pending |
| PRO-14 | Pausas | Pending |
| PRO-15 | Pausas | Pending |
| PRO-16 | Pausas | Pending |
| PRO-17 | Pausas | Pending |
| PRO-18 | Pausas | Pending |
| PRO-19 | Pausas | Pending |
| PRO-20 | Pausas | Pending |
| PRO-21 | Pausas | Pending |
| PRO-22 | Pausas | Pending |

## Success Criteria

- [ ] Os testes no celular da especificação passam.
- [ ] O pico de memória sobe no máximo 50 MB, e o tempo de resposta não piora mais de 10%.
- [ ] Tom: a Karlla aprova às cegas pelo menos 36 de 40 frases do modelo. Abaixo disso, a pausa usa só as perguntas escritas à mão.
