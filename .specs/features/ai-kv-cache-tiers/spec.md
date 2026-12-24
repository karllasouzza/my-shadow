# Cache KV em camadas e refatoração dos módulos de IA Specification

**Approved**: 2026-12-23 - user: "perfeito, aprovo e sim criptografa e sim avisar tambem"

## Problem Statement

O My Shadow relê a conversa inteira a cada mensagem, porque o modo paralelo do llama.rn apaga o cache KV antes de cada pedido. No celular da Karlla, uma conversa de 1.024 tokens leva 52 s só de leitura, contra 2 s com o cache reaproveitado. A configuração do motor também usa um valor errado de memória livre, mistura núcleos rápidos e lentos e desliga a reorganização dos pesos.

## Goals

- [ ] Até 4 s entre o envio e o primeiro token, com 1.024 tokens de conversa e até 64 tokens novos, com o cache na RAM (hoje: 52 s só de leitura).
- [ ] Até 5 s no mesmo cenário depois de reabrir o app, contados a partir do modelo carregado, com o cache em arquivo.
- [ ] Pelo menos 20 tok/s de geração com o Qwen3 0.6B (hoje: 15 tok/s).
- [ ] No máximo 300 MB a mais de RAM no processo que a configuração de hoje.
- [ ] Os módulos de `shared/ai` com uma responsabilidade cada, sem código morto e sem mudança nas funções de voz, busca e download.

As metas valem para o POCO 22111317PG com o Qwen3 0.6B Q4_K_M e saem das medidas em `brainstorm.md`, com folga para a interface do app.

## Out of Scope

| Feature | Reason |
| --- | --- |
| MLA ou CSA da DeepSeek | Fazem parte do treino do modelo. Não podem ser acrescentados aos GGUF de Qwen, Llama e Gemma |
| Rust | O tempo medido está no motor C++. Reavaliar se mais de 10% do tempo até o primeiro token ficar fora dele |
| KV no armazenamento durante a geração (KVSwap) | O KV de 4.096 tokens ocupa 238 MB no Qwen3 0.6B e cabe na RAM |
| Várias conversas quentes na RAM | Voltar do arquivo custa cerca de 0,2 s a mais |
| Threads diferentes para leitura e geração | Com o cache, a leitura fica curta e o ganho seria pequeno |
| Geração especulativa | Outra frente de ganho, a medir depois desta |
| GPU e NPU | O processador do aparelho não atende ao requisito da biblioteca OpenCL do llama.rn |
| Projeto e build de iOS | Não há aparelho iOS para medir. O código compartilhado continua compatível |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| "Strata" | O motor Niko1221/Strata, com o artigo da OSDI 2026 como teoria | "Se não tiver para android" combina com um programa que só existe para computador | n |
| "cv chache da deepseek" | O cache de contexto em disco da DeepSeek | É a parte que funciona com os modelos do app | n |
| Proteção do cache em arquivo | Criptografado | O arquivo contém o texto da conversa, e o PR 181 criptografa as conversas. Karlla: "sim criptografa" | y |
| Aviso quando mensagens antigas saem do contexto | Uma linha discreta na conversa | Sem aviso, o modelo parece ter esquecido. Karlla: "sim avisar tambem" | y |
| Espaço máximo do cache em arquivo | 512 MB | Guarda cerca de 8.800 tokens do Qwen3 0.6B. O aparelho tem 175 GB livres | n |
| Contexto máximo | 4.096 tokens | É o teto que o código já usa | n |
| Recusa de modelo grande demais | O limite efetivo de hoje, baseado na RAM total | Usar a memória livre real na recusa bloquearia modelos que hoje carregam | n |
| Base do trabalho | PR 182 | Traz o motor que esta refatoração altera | n |
| Voz, ferramentas e downloads | Reorganizar sem mudar comportamento | O pedido é a refatoração completa, com foco em performance de texto | n |
| Versão do llama.rn | 0.13.0 desde a primeira tarefa | A 0.12.0-rc.9 deixa no cache um token não avaliado depois de cancelar ou atingir o limite, o que quebraria KVT-04. Medida no aparelho, a 0.13.0 leu 9% mais rápido e gerou na mesma velocidade | n |
| Expo ou app nativo | Manter o Expo | Em versão release no aparelho, sem modelo, o My Shadow usou 164 MB e um app mínimo em Kotlin 66 MB. O motor com o modelo usa 907 MB | n |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Continuar a conversa sem reler tudo ⭐ MVP

**User Story**: Como Karlla, quero que o modelo leia só o que é novo, para a resposta começar em poucos segundos.

**Why P1**: É o maior ganho medido e não depende das outras histórias.

**Acceptance Criteria**:

1. KVT-01: WHEN uma mensagem é enviada na conversa que está no cache THEN o motor SHALL avaliar no máximo os tokens da última resposta, da mensagem nova e mais 32 tokens de formatação.
2. KVT-02: WHEN uma ferramenta devolve o resultado e o modelo continua THEN o motor SHALL reaproveitar todos os tokens do início do pedido que são iguais aos do pedido anterior.
3. KVT-03: WHEN uma geração termina THEN o motor SHALL informar em `CompletionTimings` os tokens reaproveitados (`cachedTokens`) e os avaliados (`promptTokens`).
4. KVT-04: WHEN a pessoa cancela uma geração e envia outra mensagem THEN o motor SHALL produzir, com temperatura 0, o mesmo texto que produziria sem o cancelamento.
5. KVT-05: IF chega um pedido enquanto outro está em andamento THEN o motor SHALL recusar o novo com o código `BUSY`, sem alterar a geração atual.
6. KVT-06: WHERE o modelo usa janela deslizante de atenção (família Gemma 3) e o llama.rn é anterior à 0.13.0 o motor SHALL limpar o cache antes de cada pedido.
7. KVT-07: The motor SHALL usar um único caminho de geração, sem o modo paralelo do llama.rn.

**Independent Test**: Conversar cinco turnos no celular e ver no log que os tokens avaliados não crescem com a conversa.

---

### P1: Configurar o motor pelo aparelho real ⭐ MVP

**User Story**: Como Karlla, quero que o app use os núcleos e a memória que o celular tem de fato, para gerar mais rápido sem travar.

**Why P1**: A mudança de configuração levou a geração de 15 para 25 tok/s na medição.

**Acceptance Criteria**:

1. KVT-08: WHEN um modelo é carregado no Android THEN o sistema SHALL obter a memória disponível do campo `MemAvailable` do sistema, e não da memória usada pelo app.
2. KVT-09: WHEN o aparelho tem núcleos com frequências máximas diferentes THEN o sistema SHALL usar um número de threads igual ao de núcleos acima da menor frequência, com mínimo de 2.
3. KVT-10: IF as frequências não puderem ser lidas ou forem todas iguais THEN o sistema SHALL usar 4 threads, ou o total de núcleos quando houver menos de 4.
4. KVT-11: WHEN a memória disponível é maior ou igual a 1,5 vez o arquivo do modelo, mais o KV de 1.024 tokens, mais 512 MB, THEN o sistema SHALL ligar a reorganização dos pesos.
5. KVT-12: IF a memória disponível for menor que esse valor THEN o sistema SHALL carregar o modelo com a reorganização dos pesos desligada.
6. KVT-13: WHEN o contexto é calculado THEN o sistema SHALL usar o maior múltiplo de 256 entre 1.024 e 4.096 tokens cujo KV caiba na memória disponível, descontados o modelo e 512 MB de reserva, e ocupe no máximo 256 MB ou um quinto do que sobrar, o que for maior.
7. KVT-14: The sistema SHALL calcular os bytes de KV por token pelos metadados do GGUF (camadas, cabeças KV e dimensões de chave e valor).
8. KVT-15: The sistema SHALL usar KV `f16` quando 1.024 tokens couberem nele e `q8_0` quando só couberem assim. IF o contexto de 1.024 tokens não couber com KV `q8_0` THEN o sistema SHALL usar KV `q4_0` com 1.024 tokens.
9. KVT-16: IF 1,5 vez o arquivo do modelo passar de 75% da RAM total menos a reserva do sistema THEN o sistema SHALL recusar a carga com `INSUFFICIENT_MEMORY`.
10. KVT-17: IF a memória disponível não puder ser lida THEN o sistema SHALL usar 1.024 tokens de contexto com a reorganização dos pesos desligada.
11. KVT-18: The sistema SHALL usar a GPU no Android somente quando o llama.rn informar que carregou uma biblioteca com OpenCL.

**Independent Test**: Carregar o Qwen3 0.6B no POCO e ver no log 2 threads, reorganização ligada e contexto coerente com `MemAvailable`.

---

### P1: Conversas longas sem falhar ⭐ MVP

**User Story**: Como Karlla, quero continuar uma conversa longa sem erro, mesmo quando ela passa do que o modelo consegue ler.

**Why P1**: Sem limite, a conversa para de funcionar, e cortar uma mensagem por turno anularia o cache.

**Acceptance Criteria**:

1. KVT-19: WHEN os tokens da conversa mais 512 tokens de resposta passam do contexto THEN o motor SHALL retirar do pedido os turnos completos mais antigos até a conversa ocupar no máximo 50% do contexto.
2. KVT-20: WHILE a conversa cortada mais 512 tokens de resposta cabem no contexto o motor SHALL manter o mesmo ponto de corte nos turnos seguintes.
3. KVT-21: The motor SHALL manter em todo pedido as instruções de sistema e a última mensagem da pessoa.
4. KVT-22: IF a última mensagem sozinha, mais 512 tokens de resposta, passar do contexto THEN o motor SHALL recusar o pedido com o código `MESSAGE_TOO_LONG`.
5. KVT-23: WHEN o motor corta mensagens antigas THEN a conversa SHALL mostrar "Mensagens mais antigas não estão sendo lidas pelo modelo".
6. KVT-24: The corte SHALL afetar somente o pedido ao modelo, sem alterar as mensagens salvas.
7. KVT-25: IF o pedido for recusado com `MESSAGE_TOO_LONG` THEN a conversa SHALL mostrar "Esta mensagem é longa demais para o modelo. Envie um texto menor."

**Independent Test**: Com contexto de 1.024 tokens, conversar até o corte e ver que a resposta sai, o aviso aparece e o histórico continua completo.

---

### P1: Retomar conversas depois de trocar ou reabrir o app ⭐ MVP

**User Story**: Como Karlla, quero voltar a uma conversa antiga e receber a resposta logo, sem o modelo reler tudo.

**Why P1**: É a segunda camada do Strata e da DeepSeek, e cobre o caso em que o Android encerra o app.

**Acceptance Criteria**:

1. KVT-26: WHEN a pessoa envia uma mensagem em outra conversa THEN o motor SHALL gravar em arquivo o cache da conversa anterior antes de carregar o da nova.
2. KVT-27: WHEN o app vai para segundo plano sem geração em andamento THEN o motor SHALL gravar em arquivo o cache da conversa atual.
3. KVT-28: WHEN o modelo é descarregado THEN o motor SHALL gravar o cache da conversa atual antes de liberar a memória.
4. KVT-29: IF o cache avançou menos de 256 tokens desde a última gravação THEN o motor SHALL manter o arquivo existente.
5. KVT-30: WHEN a pessoa envia uma mensagem em uma conversa com arquivo válido e fora da RAM THEN o motor SHALL carregar o arquivo antes de avaliar o pedido.
6. KVT-31: The motor SHALL aceitar um arquivo somente quando forem iguais o modelo, o tamanho do arquivo do modelo, o tipo do KV, a versão do llama.rn e a versão do formato, e quando os tokens salvos couberem no contexto atual.
7. KVT-32: IF o arquivo estiver ausente, inválido ou corrompido THEN o motor SHALL apagar o arquivo, limpar o cache e responder relendo a conversa.
8. KVT-33: The motor SHALL gravar em um arquivo temporário e renomeá-lo somente depois da gravação completa.
9. KVT-34: WHEN a soma dos arquivos passa de 512 MB THEN o motor SHALL apagar os usados há mais tempo até ficar dentro do limite.
10. KVT-35: IF houver menos de 1 GB livre no armazenamento THEN o motor SHALL deixar de gravar novos arquivos de cache.
11. KVT-36: IF a gravação falhar THEN o motor SHALL registrar o erro no log e manter a conversa funcionando.

**Independent Test**: Encerrar o app, reabrir a conversa de 1.024 tokens e receber o primeiro token em até 5 s depois do modelo carregado.

---

### P1: Privacidade do cache ⭐ MVP

**User Story**: Como Karlla, quero que o cache não exponha conversas que o app protege.

**Why P1**: O arquivo de cache contém os tokens da conversa. A Karlla escolheu o cache criptografado.

**Acceptance Criteria**:

1. KVT-37: The sistema SHALL guardar os arquivos de cache criptografados com AES-256-GCM, com uma chave mantida no Android Keystore.
2. KVT-38: WHEN um arquivo é carregado THEN o sistema SHALL apagar a cópia temporária sem criptografia assim que a carga terminar, com sucesso ou erro.
3. KVT-39: WHEN o app inicia THEN o sistema SHALL apagar qualquer cópia temporária deixada por um encerramento inesperado.
4. KVT-40: WHEN uma conversa é apagada THEN o sistema SHALL apagar o arquivo de cache dela e, se ela estiver na RAM, limpar o cache da RAM.
5. KVT-41: WHEN um modelo é removido THEN o sistema SHALL apagar todos os arquivos de cache desse modelo.
6. KVT-42: The sistema SHALL guardar os arquivos na pasta de cache do app, que fica fora do backup do Android.

**Independent Test**: Procurar no arquivo de cache uma frase da conversa e não encontrar; apagar a conversa e ver que o arquivo sumiu.

---

### P1: Medir no celular com um comando ⭐ MVP

**User Story**: Como Karlla, quero comparar antes e depois no meu celular, sem risco para as minhas conversas.

**Why P1**: Ela pediu testes de performance no aparelho, e as metas só valem se forem medidas no app.

**Acceptance Criteria**:

1. KVT-43: The versão de teste SHALL usar o identificador `com.myshadow.app.perf`, instalada ao lado do app atual.
2. KVT-44: WHEN o comando `bun run perf:android` é executado THEN o sistema SHALL medir quatro cenários: primeira mensagem, turno seguinte com 1.024 tokens, volta a uma conversa após reabrir o app e segunda volta de ferramenta.
3. KVT-45: WHEN a medição termina THEN o sistema SHALL gravar em JSON, por cenário, a mediana de 3 rodadas de tempo até o primeiro token, tokens reaproveitados, tokens avaliados, tok/s de geração e memória do processo.
4. KVT-46: The relatório SHALL incluir a temperatura da bateria no início e no fim de cada cenário.
5. KVT-47: WHEN a medição termina THEN o sistema SHALL separar o tempo gasto no motor nativo do tempo gasto no código do app.
6. KVT-48: The medição SHALL usar somente conversas fictícias.

**Independent Test**: Rodar o comando com o celular conectado e abrir o JSON gerado.

---

### P2: Módulos de IA com uma responsabilidade cada

**User Story**: Como desenvolvedora, quero módulos pequenos e com limites claros, para alterar um sem quebrar os outros.

**Why P2**: O ganho de performance não depende desta reorganização, que toca muitos arquivos.

**Acceptance Criteria**:

1. KVT-49: The `shared/ai` SHALL separar em módulos distintos o ciclo de vida do modelo, a geração, o cache de contexto, o perfil do aparelho, as ferramentas, a voz e os downloads.
2. KVT-50: The telas e hooks SHALL importar cada módulo de IA somente pelo `index.ts` dele.
3. KVT-51: The módulos de IA SHALL usar um único tipo `Result` e uma única tabela de códigos de erro.
4. KVT-52: The refatoração SHALL remover as funções e os campos sem uso de `shared/device.ts` e de `shared/ai`.
5. KVT-53: The testes de voz, ferramentas e downloads que passam no PR 182 SHALL continuar passando com as mesmas verificações.

**Independent Test**: Rodar tipos, lint e testes, e usar voz, busca e download no celular.

---

### P2: Preparar o cache enquanto a pessoa lê

**User Story**: Como Karlla, quero que o app use a pausa entre mensagens para adiantar trabalho.

**Why P2**: O formato do Qwen3 muda a última resposta quando ela vira histórico, então ela é relida no turno seguinte.

**Acceptance Criteria**:

1. KVT-54: WHEN uma resposta termina e nenhum pedido chega em 1 segundo THEN o motor SHALL avaliar a última resposta no formato de histórico, sem gerar texto.
2. KVT-55: WHEN a pessoa envia uma mensagem durante essa preparação THEN o motor SHALL interrompê-la em até 1,2 s, aproveitando os tokens já lidos.
3. KVT-56: WHEN um modelo termina de carregar THEN o motor SHALL avaliar as definições das ferramentas ativas e manter esse trecho no cache.

**Independent Test**: Esperar 10 s após uma resposta, enviar outra mensagem e ver no log que só ela foi avaliada.

---

### P2: Atualizar o llama.rn para 0.13.0

**User Story**: Como Karlla, quero que os modelos Gemma também reaproveitem o cache.

**Why P2**: A versão 0.13.0 protege o reaproveitamento em modelos com janela deslizante, mas traz uma versão bem mais nova do llama.cpp.

**Acceptance Criteria**:

1. KVT-57: WHEN o app usa o llama.rn 0.13.0 THEN o motor SHALL reaproveitar o cache também nos modelos Gemma 3.
2. KVT-58: IF a mediana de geração ou de primeiro token piorar mais de 5% em relação à 0.12.0-rc.9 THEN a atualização SHALL ficar fora desta entrega.

**Independent Test**: Rodar `perf:android` nas duas versões e comparar os relatórios.

---

## Ajustes depois da medição no app

Feitos em 2026-12-23, depois da aprovação, e apresentados à Karlla no relatório final.

| Requisito | Antes | Agora | Por quê |
| --- | --- | --- | --- |
| KVT-04 | Mesmo texto do cache vazio | Mesmo texto de quando nada é cancelado | O llama.cpp arredonda de forma diferente conforme o tamanho dos blocos lidos, mesmo sem cache. A diferença medida foi menor que 0,0005 (divergência KL), com o mesmo primeiro token, e cancelar não a aumenta |
| KVT-13, KVT-15 | KV em `q8_0`, contexto só pela memória | KV em `f16`, até 256 MB ou um quinto da sobra | Com `f16` e blocos de 64 tokens a leitura foi de 40 para 65 tok/s com 768 tokens no contexto. O limite mantém a memória perto da de antes |
| KVT-55 | 500 ms | 1,2 s | O motor só para entre blocos, e o `f16` só é rápido com blocos de 64 tokens. O que foi lido é aproveitado, então a resposta não atrasa |
| Meta de geração | 20 tok/s sempre | 20 tok/s em conversas curtas | Com 1.000 tokens no contexto, a memória do celular limita a geração |

## Edge Cases

- KVT-59: IF a geração falhar por falta de memória THEN o motor SHALL descartar o cache da RAM e recarregar o modelo com metade do contexto, com mínimo de 512 tokens.
- KVT-60: WHEN a pessoa repete a última mensagem THEN o motor SHALL reaproveitar o cache até o início da resposta descartada.
- KVT-61: WHEN o raciocínio é ligado ou desligado entre turnos THEN o motor SHALL reaproveitar os tokens iguais e avaliar o restante.
- KVT-62: IF o app for encerrado durante a gravação de um cache THEN o motor SHALL manter válido o arquivo anterior.

## Dimensões implícitas

| Dimensão | Onde está |
| --- | --- |
| Validação e limites | KVT-13, KVT-19, KVT-22 |
| Falhas e falhas parciais | KVT-32, KVT-33, KVT-36, KVT-59, KVT-62 |
| Repetição e duplicidade | KVT-29, KVT-60 |
| Acesso e limites de uso | N/A porque tudo roda no aparelho, com uma pessoa |
| Concorrência e ordem | KVT-05, KVT-26, KVT-55 |
| Vida útil dos dados | KVT-34, KVT-38 a KVT-41 |
| Observabilidade | KVT-03, KVT-45 a KVT-47 |
| Falha de dependência externa | KVT-10, KVT-17, KVT-35 |
| Transições de estado | KVT-27, KVT-28, KVT-55 |

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| KVT-01 | P1: Continuar a conversa sem reler tudo | T5 | Implementing |
| KVT-02 | P1: Continuar a conversa sem reler tudo | T4 | Implementing |
| KVT-03 | P1: Continuar a conversa sem reler tudo | T4 | Implementing |
| KVT-04 | P1: Continuar a conversa sem reler tudo | T5 | Implementing |
| KVT-05 | P1: Continuar a conversa sem reler tudo | T5 | Implementing |
| KVT-06 | P1: Continuar a conversa sem reler tudo | T5 | Implementing |
| KVT-07 | P1: Continuar a conversa sem reler tudo | T4 | Implementing |
| KVT-08 | P1: Configurar o motor pelo aparelho real | T2 | Implementing |
| KVT-09 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-10 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-11 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-12 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-13 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-14 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-15 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-16 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-17 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-18 | P1: Configurar o motor pelo aparelho real | T3 | Implementing |
| KVT-19 | P1: Conversas longas sem falhar | T6 | Implementing |
| KVT-20 | P1: Conversas longas sem falhar | T6 | Implementing |
| KVT-21 | P1: Conversas longas sem falhar | T6 | Implementing |
| KVT-22 | P1: Conversas longas sem falhar | T6 | Implementing |
| KVT-23 | P1: Conversas longas sem falhar | T7 | Implementing |
| KVT-24 | P1: Conversas longas sem falhar | T6 | Implementing |
| KVT-25 | P1: Conversas longas sem falhar | T7 | Implementing |
| KVT-26 | P1: Retomar conversas | T10 | Implementing |
| KVT-27 | P1: Retomar conversas | T10 | Implementing |
| KVT-28 | P1: Retomar conversas | T10 | Implementing |
| KVT-29 | P1: Retomar conversas | T10 | Implementing |
| KVT-30 | P1: Retomar conversas | T10 | Implementing |
| KVT-31 | P1: Retomar conversas | T9 | Implementing |
| KVT-32 | P1: Retomar conversas | T9 | Implementing |
| KVT-33 | P1: Retomar conversas | T8 | Implementing |
| KVT-34 | P1: Retomar conversas | T9 | Implementing |
| KVT-35 | P1: Retomar conversas | T9 | Implementing |
| KVT-36 | P1: Retomar conversas | T9 | Implementing |
| KVT-37 | P1: Privacidade do cache | T8 | Implementing |
| KVT-38 | P1: Privacidade do cache | T9 | Implementing |
| KVT-39 | P1: Privacidade do cache | T9 | Implementing |
| KVT-40 | P1: Privacidade do cache | T12 | Implementing |
| KVT-41 | P1: Privacidade do cache | T12 | Implementing |
| KVT-42 | P1: Privacidade do cache | T9 | Implementing |
| KVT-43 | P1: Medir no celular | T13 | Implementing |
| KVT-44 | P1: Medir no celular | T13 | Implementing |
| KVT-45 | P1: Medir no celular | T14 | Implementing |
| KVT-46 | P1: Medir no celular | T13 | Implementing |
| KVT-47 | P1: Medir no celular | T13 | Implementing |
| KVT-48 | P1: Medir no celular | T13 | Implementing |
| KVT-49 | P2: Módulos de IA | T17 | Implementing |
| KVT-50 | P2: Módulos de IA | T18 | Implementing |
| KVT-51 | P2: Módulos de IA | T16 | Implementing |
| KVT-52 | P2: Módulos de IA | T18 | Implementing |
| KVT-53 | P2: Módulos de IA | T17 | Implementing |
| KVT-54 | P2: Preparar o cache | T15 | Implementing |
| KVT-55 | P2: Preparar o cache | T15 | Implementing |
| KVT-56 | P2: Preparar o cache | T15 | Implementing |
| KVT-57 | P2: Atualizar o llama.rn | T1 | Implementing |
| KVT-58 | P2: Atualizar o llama.rn | T1 | Implementing |
| KVT-59 | Edge Cases | T5 | Implementing |
| KVT-60 | Edge Cases | T5 | Implementing |
| KVT-61 | Edge Cases | T5 | Implementing |
| KVT-62 | Edge Cases | T9 | Implementing |

**Coverage:** 62 total, 62 mapped to tasks.

## Sources

- Pedido da Karlla de 2026-12-23: escopo, ordem do trabalho, base em artigos e testes no celular.
- `brainstorm.md`: medidas, comparação das referências e abordagens.
- [Strata, motor](https://github.com/Niko1221/Strata) e [artigo da OSDI 2026](https://arxiv.org/abs/2508.18572): conversa viva, conversas paradas e camadas (KVT-01, KVT-26 a KVT-30).
- [Cache de contexto da DeepSeek](https://api-docs.deepseek.com/guides/kv_cache): prefixo em disco e métricas de acerto (KVT-03, KVT-30).
- [Agent Memory Below the Prompt](https://arxiv.org/abs/2603.04428): KV quantizado persistido (KVT-26, KVT-31).
- [LLMs em celulares comuns](https://arxiv.org/abs/2410.03613): threads nos núcleos rápidos (KVT-09).
- [LLMS](https://arxiv.org/abs/2403.11805): cache separado por conversa (KVT-26, KVT-34).
- [llama.rn 0.13.0](https://github.com/mybigday/llama.rn/releases/tag/v0.13.0): proteção para janela deslizante (KVT-57).

---

## Success Criteria

- [ ] `bun run perf:android` mostra até 4 s no turno seguinte e até 5 s na volta após reabrir o app.
- [ ] A geração fica em pelo menos 20 tok/s em conversas curtas e não piora em conversas longas.
- [ ] A memória do processo sobe no máximo 300 MB em relação à configuração de hoje.
- [ ] As conversas e os modelos do app instalado continuam intactos depois dos testes.
