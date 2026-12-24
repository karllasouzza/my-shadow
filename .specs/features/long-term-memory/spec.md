# Memória de longo prazo da Sombra Specification

**Approved**: Karlla, 2026-12-24, com a opção (a) nas duas perguntas
**Base de código**: PR 184 (telas), PR 181 (criptografia) e a branch `refactor/ai-kv-cache-tiers` (motor)

## Problem Statement

A Sombra só conhece o que cabe na conversa aberta, hoje cerca de 2.800 tokens. O que foi dito em outra conversa, ou no começo de uma longa, se perde. Aumentar o contexto não resolve sozinho: no celular da Karlla, o modelo lê cerca de 57 tokens novos por segundo, então reler 8.000 tokens levaria mais de 2 minutos.

## Goals

- [ ] A Sombra usa, em qualquer conversa, algo que a pessoa contou em outra.
- [ ] As lembranças acrescentam no máximo 2,5 s ao tempo até a primeira palavra (medido no POCO 22111317PG, Qwen3 0.6B).
- [ ] Em um conjunto de teste fictício em português, a lembrança certa está entre as 3 escolhidas em pelo menos 70% das perguntas.
- [ ] Nada é lembrado sem a pessoa saber, e tudo o que foi lembrado pode ser visto, corrigido e apagado.
- [ ] Nenhuma lembrança sai do celular.

## Como funciona

1. **Guardar.** A pessoa toca em "Lembrar disto" em uma mensagem, ou a Sombra sugere trechos quando a conversa para.
2. **Confirmar.** Uma sugestão só vira lembrança depois do sim da pessoa.
3. **Buscar.** A cada mensagem, o app procura as lembranças relacionadas, sem usar o modelo.
4. **Usar.** Até 3 lembranças, com a data, entram junto da mensagem enviada ao modelo.

A lembrança é a **frase da própria pessoa**. O modelo só aponta qual frase vale guardar, sem reescrever, porque modelos menores erram mais ao extrair preferências (ConvoMem, ver Sources).

## Out of Scope

| Feature | Reason |
| --- | --- |
| Lembrar de notificações e do uso de apps | São outros dados e outras permissões. Podem virar uma fonte depois |
| Grafo de conhecimento e vários modelos, como no LightMem | O LightMem usa um modelo grande para organizar a memória; aqui tudo roda em um modelo pequeno |
| Sincronizar ou exportar | Criaria uma cópia fora do celular |
| Interpretações sobre a pessoa ("você evita conflitos") | O app guarda o que foi dito, não conclusões. O Espelho pode tratar disso em outra spec |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Sugestões automáticas | Pedem confirmação | São dados íntimos, e o modelo pequeno erra. Pergunta 1 | s |
| Apagar uma conversa | Apaga junto as lembranças que vieram dela | Quem apaga uma conversa espera que ela suma. Pergunta 2 | s |
| Armazenamento | Arquivo MMKV criptografado próprio, com a mesma técnica do PR 181 | O app já tem as peças; não exige biblioteca nova | n |
| Busca | Por palavras (BM25), em TypeScript, na RAM | Rápida, sem outro modelo na memória. A busca por significado é P2 | n |
| Lembranças por mensagem | Até 3, com até 120 tokens no total | 120 tokens custam cerca de 2 s de leitura neste celular | n |
| Lembranças fixas | Até 80 tokens no início do pedido | Ficam no cache e são lidas uma vez por conversa | n |
| Limite total | 1.000 lembranças | Mantém a busca na RAM simples | n |

**Perguntas respondidas pela Karlla em 2026-12-24, opção (a) nas duas:**

1. **Como as sugestões viram lembranças?** (a) a Sombra sugere e a pessoa confirma, recomendado; (b) a Sombra guarda sozinha e avisa; (c) só o que a pessoa mandar guardar.
2. **Ao apagar uma conversa, o que acontece com as lembranças dela?** (a) somem junto, recomendado; (b) ficam; (c) o app pergunta a cada vez.

Os critérios abaixo descrevem a opção (a) das duas perguntas.

---

## User Stories

### P1: Guardar algo por vontade própria ⭐ MVP

**User Story**: Como Karlla, quero mandar a Sombra lembrar de algo que eu disse, para não precisar repetir.

**Why P1**: É a parte sem erro possível do modelo e já entrega a memória entre conversas.

**Acceptance Criteria**:

1. MEM-01: WHEN a pessoa toca em "Lembrar disto" em uma mensagem dela THEN o sistema SHALL abrir o texto para ajuste e, ao confirmar, guardar a lembrança.
2. MEM-02: The sistema SHALL guardar em cada lembrança o texto, a frase original, a data da mensagem, a conversa e a mensagem de origem.
3. MEM-03: IF o texto tiver mais de 200 caracteres THEN o sistema SHALL pedir para encurtá-lo antes de guardar.
4. MEM-04: WHEN a pessoa guarda um texto igual ao de uma lembrança existente, sem contar maiúsculas, acentos e pontuação, THEN o sistema SHALL atualizar a data da existente, sem criar outra.
5. MEM-05: IF já houver 1.000 lembranças THEN o sistema SHALL recusar a nova e mostrar "A memória está cheia. Apague algo para guardar mais."

**Independent Test**: Guardar "Minha prova de inglês é em março", fechar o app, reabrir e ver a lembrança.

---

### P1: Usar as lembranças na conversa ⭐ MVP

**User Story**: Como Karlla, quero que a Sombra se lembre do que importa para a pergunta que fiz.

**Why P1**: Sem isso, guardar não muda as respostas.

**Acceptance Criteria**:

1. MEM-06: WHEN uma mensagem é enviada, por texto ou voz, THEN o sistema SHALL buscar lembranças relacionadas a ela e à mensagem anterior da pessoa.
2. MEM-07: The busca SHALL ignorar maiúsculas, acentos e palavras muito comuns do português.
3. MEM-08: The sistema SHALL incluir no pedido no máximo 3 lembranças e 120 tokens, das mais relacionadas para as menos.
4. MEM-09: IF nenhuma lembrança tiver palavra relevante em comum com a busca THEN o sistema SHALL enviar o pedido sem lembranças.
5. MEM-10: IF duas lembranças tiverem a mesma pontuação THEN o sistema SHALL preferir a mais recente.
6. MEM-11: The sistema SHALL colocar as lembranças junto da última mensagem do pedido, sem alterar as instruções de sistema nem as mensagens anteriores.
7. MEM-12: The sistema SHALL escrever cada lembrança com a data e instruir o modelo a ignorá-la quando não ajudar.
8. MEM-13: The sistema SHALL manter o texto da mensagem salva igual ao que a pessoa escreveu.
9. MEM-14: The sistema SHALL deixar de incluir uma lembrança cuja mensagem de origem já está no pedido.
10. MEM-15: The busca SHALL terminar em até 50 ms com 1.000 lembranças no POCO 22111317PG.
11. MEM-16: IF a leitura ou a busca de lembranças falhar THEN o sistema SHALL responder sem elas e registrar o erro, sem o conteúdo.
12. MEM-17: WHEN o corte de conversa longa calcula o que cabe THEN o sistema SHALL contar os tokens das lembranças.

**Independent Test**: Guardar a data da prova em uma conversa, abrir outra, perguntar "quando é minha prova de inglês?" e receber "março".

---

### P1: Ver, corrigir e apagar ⭐ MVP

**User Story**: Como Karlla, quero controlar o que a Sombra sabe sobre mim.

**Why P1**: São dados íntimos. Sem controle, a memória não deve existir.

**Acceptance Criteria**:

1. MEM-18: The tela "O que a Sombra sabe" SHALL mostrar a linha "Lembranças" com a quantidade e abrir a lista.
2. MEM-19: The lista SHALL mostrar o texto e a data de cada lembrança, da mais recente para a mais antiga, e permitir busca.
3. MEM-20: WHEN a pessoa corrige uma lembrança THEN o sistema SHALL usar o texto novo a partir da mensagem seguinte e manter a frase original visível no detalhe.
4. MEM-21: WHEN a pessoa apaga uma lembrança THEN o sistema SHALL apagar o texto, a frase original e os caches de conversa em que ela foi usada.
5. MEM-22: WHEN a pessoa vai apagar uma lembrança THEN o sistema SHALL avisar que a mensagem original continua na conversa.
6. MEM-23: WHEN uma conversa é apagada THEN o sistema SHALL apagar as lembranças e sugestões que vieram dela, e o aviso de confirmação SHALL dizer quantas são.
7. MEM-24: WHEN a pessoa escolhe "Esquecer tudo" e confirma THEN o sistema SHALL apagar todas as lembranças, sugestões e caches de conversa.
8. MEM-25: WHILE a memória estiver desligada o sistema SHALL não buscar, usar nem sugerir lembranças, e SHALL manter as existentes até a pessoa apagar.
9. MEM-26: WHEN uma resposta usou lembranças THEN a conversa SHALL mostrar "Lembrei de N coisas" e, ao toque, quais foram.

**Independent Test**: Apagar a lembrança da prova, perguntar de novo em uma conversa nova e ver que a Sombra não sabe.

---

### P1: Privacidade ⭐ MVP

**User Story**: Como Karlla, quero que minhas lembranças sejam tão protegidas quanto as conversas.

**Acceptance Criteria**:

1. MEM-27: The sistema SHALL guardar lembranças e sugestões em um arquivo criptografado próprio, com a chave no armazenamento seguro do aparelho, como no PR 181.
2. MEM-28: IF o armazenamento criptografado não abrir THEN o sistema SHALL desligar a memória e avisar, sem gravar nada em texto aberto.
3. MEM-29: The sistema SHALL não enviar lembranças pela rede por conta própria. O texto de uma busca na web, que o modelo pode compor a partir delas, SHALL continuar visível e sujeito à permissão a cada busca.
4. MEM-30: The logs e as métricas SHALL conter só quantidades e tempos, nunca o texto de lembranças.
5. MEM-31: The widgets e notificações SHALL não mostrar lembranças.

**Independent Test**: Procurar no armazenamento do app o texto de uma lembrança e não encontrar.

---

### P2: Sugestões da Sombra

**User Story**: Como Karlla, quero que a Sombra perceba o que vale lembrar, para eu não ter que marcar tudo.

**Why P2**: Depende da qualidade do modelo, que a comparação entre Qwen3 e Qwen3.5 vai medir.

**Acceptance Criteria**:

1. MEM-32: WHEN uma conversa com mensagens novas fica 60 segundos parada com o app aberto THEN o sistema SHALL pedir ao modelo até 3 trechos das mensagens da pessoa que valham lembrar.
2. MEM-33: The sistema SHALL ler só as mensagens da pessoa ainda não analisadas, com até 512 tokens por vez.
3. MEM-34: IF um trecho devolvido não existir, igual, em uma mensagem da pessoa THEN o sistema SHALL descartá-lo.
4. MEM-35: WHEN a pessoa envia uma mensagem durante a análise THEN o sistema SHALL interrompê-la e iniciar o pedido em até 1 segundo.
5. MEM-36: WHEN a análise termina ou é interrompida THEN o sistema SHALL restaurar o cache da conversa.
6. MEM-37: The aba Espelho SHALL mostrar as sugestões com "Guardar", "Ajustar" e "Não guardar".
7. MEM-38: WHEN a pessoa recusa uma sugestão THEN o sistema SHALL apagá-la e não sugerir o mesmo trecho de novo.
8. MEM-39: The sistema SHALL usar uma sugestão na conversa somente depois de confirmada.
9. MEM-40: WHILE houver 10 sugestões sem resposta o sistema SHALL não criar outras.
10. MEM-41: IF a bateria estiver abaixo de 20% fora do carregador THEN o sistema SHALL adiar a análise.

**Independent Test**: Contar um plano em uma conversa, esperar a análise e ver a frase exata em Espelho.

---

### P2: Lembranças fixas

**User Story**: Como Karlla, quero marcar o que a Sombra nunca deve esquecer, como meu nome e meu objetivo.

**Why P2**: A busca por palavras não traz o objetivo quando a pergunta não fala dele.

**Acceptance Criteria**:

1. MEM-42: WHEN a pessoa marca uma lembrança como fixa THEN o sistema SHALL incluí-la no início de todo pedido, no máximo 80 tokens somando todas.
2. MEM-43: IF uma nova fixa passar de 80 tokens THEN o sistema SHALL pedir para soltar outra antes.

**Independent Test**: Fixar "Quero ler mais", pedir uma ideia para a noite e ver no pedido que ela foi incluída.

---

### P2: Busca por significado

**User Story**: Como Karlla, quero que a Sombra ache a lembrança mesmo quando uso outras palavras.

**Why P2**: Exige outro modelo, de 132 MB. Só vale se melhorar a busca de forma medida.

**Acceptance Criteria**:

1. MEM-44: WHERE a busca por palavras acerta menos de 70% no conjunto de teste, ou a combinada acerta pelo menos 10 pontos a mais, o sistema SHALL combinar as duas pontuações.
2. MEM-45: IF a memória disponível não comportar o modelo de busca junto do modelo de texto THEN o sistema SHALL usar só a busca por palavras.

**Independent Test**: Guardar "Tenho medo de falar em público" e perguntar "como me acalmo antes da apresentação?".

---

## Edge Cases

- MEM-46: WHEN uma mensagem de origem é apagada ou substituída THEN a lembrança SHALL continuar, com a frase original.
- MEM-47: IF duas lembranças se contradizem THEN o sistema SHALL enviar as duas com as datas, a mais recente primeiro.
- MEM-48: IF o app for encerrado durante uma gravação THEN o sistema SHALL manter íntegras as lembranças anteriores.
- MEM-49: WHEN o modelo de texto é trocado THEN as lembranças SHALL continuar valendo, porque são texto.
- MEM-50: IF a última mensagem mais as lembranças não couberem no contexto THEN o sistema SHALL retirar primeiro as lembranças.

## Efeito no cache KV

Colocar lembranças no início mudaria o começo do pedido a cada mensagem e faria o modelo reler a conversa toda. Junto da última mensagem, o começo continua igual. Como elas não ficam no histórico, no turno seguinte o modelo relê a última pergunta e a última resposta. A preparação nas pausas (KVT-54) já relê a resposta e deve passar a incluir a pergunta. O limite de KVT-01 precisa somar os tokens dessa pergunta.

## Dimensões implícitas

| Dimensão | Onde está |
| --- | --- |
| Validação e limites | MEM-03, MEM-05, MEM-08, MEM-40, MEM-43 |
| Falhas e falhas parciais | MEM-16, MEM-28, MEM-48 |
| Repetição e duplicidade | MEM-04, MEM-14, MEM-38 |
| Acesso e limites de uso | N/A porque tudo roda no aparelho, com uma pessoa |
| Concorrência e ordem | MEM-35, MEM-36 |
| Vida útil dos dados | MEM-21 a MEM-25 |
| Observabilidade | MEM-26, MEM-30 |
| Falha de dependência externa | MEM-28, MEM-45 |

A tabela de rastreio e as tarefas vêm na fase Tasks, depois da aprovação.

## Sources

- [LightMem](https://arxiv.org/html/2604.07798): buscar poucas lembranças usa cerca de 1.150 tokens, contra 16.910 relendo tudo; separa o trabalho rápido do que roda depois (MEM-08, MEM-32).
- [ConvoMem](https://arxiv.org/html/2511.10523v1): na extração de preferências em uma passada, o modelo menor acertou 28,1% e o maior, 68,0% (guardar a frase original, MEM-02 e MEM-34). O mesmo artigo mostra que reler tudo acerta mais do que buscar quando o histórico é curto; aqui o limite é o tempo de leitura do celular.
- [LongMemEval](https://arxiv.org/html/2410.10813v2): indexar só o que a pessoa disse e usar datas (MEM-12, MEM-33). A busca por período de tempo ficou fora, porque um modelo de 8B já inventava as datas.
- [Busca em histórico pessoal](https://arxiv.org/pdf/2608.27809): BM25 acertou 0,584 e a combinação com busca por significado, 0,697, em 100 perguntas de uma só pessoa (P1 com palavras, P2 combinada).
- [BM25 em LongMemEval e LoCoMo](https://arxiv.org/html/2606.04194): no primeiro, combinar não trouxe ganho claro; no segundo, trouxe 11 pontos (MEM-44).
- [multilingual-e5-small em GGUF](https://huggingface.co/TwinSunsLLC/multilingual-e5-small-gguf): 132 MB, licença MIT (P2).
- Medição da refatoração, 2026-12-24: cerca de 1.000 tokens lidos do zero em 17,4 s no celular da Karlla.
- PR 181: chave no armazenamento seguro e arquivo criptografado (MEM-27).

---

## Success Criteria

- [ ] O teste entre conversas (prova em março) passa no celular.
- [ ] A lembrança certa está entre as 3 em pelo menos 70% de 60 perguntas fictícias em português, sobre 100 lembranças fictícias.
- [ ] Em 20 perguntas sem lembrança relacionada, no máximo 4 recebem alguma.
- [ ] O tempo até a primeira palavra sobe no máximo 2,5 s com 3 lembranças.
- [ ] Depois de "Esquecer tudo", o texto das lembranças não aparece em nenhum arquivo legível do app, e nenhuma volta a ser usada.
