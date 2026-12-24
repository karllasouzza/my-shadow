# Cache KV em camadas verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at cea080c (ainda não gerado; a medição no aparelho está em andamento)
**Verifier**: independent sub-agent (author != verifier)

Os testes foram julgados pelo código-fonte. Nenhuma prova foi dada como aprovada: `proofs.md` e `evidence/perf-android.json` não existiam. Nas linhas `run perf`, "sim" quer dizer que a condição de `report.mjs` falharia se a afirmação fosse falsa.

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `report.mjs` `turno seguinte avalia só o que é novo`; cenário `runSession` (`turno seguinte`) | sim |
| C2 | `report.mjs` `ferramenta reaproveita o pedido anterior`; cenário `measureTool` | sim - com folga de 8 tokens |
| C3 | `stream.test.ts` `informa tokens reaproveitados e avaliados` | sim |
| C4 | `report.mjs` `cancelar não muda a resposta seguinte`; cenário `runChecks` (`texto após cancelar`) | não - o resultado do pedido cancelado é ignorado (`scenarios.ts:248`); se o cancelamento não acontecer, passa igual |
| C5 | `engine.test.ts` `recusa pedido simultâneo com BUSY` | sim |
| C6 | `node -e` sobre `llama.rn/package.json` | sim |
| C7 | `engine.test.ts` `gera sem o modo paralelo` | sim |
| C8 | `config.test.ts` `usa a memória disponível do sistema` | não - o módulo nativo é simulado; ler `MemFree` passaria. Quem prova `MemAvailable` é `DeviceInfoTest.kt`, que o check não cita |
| C9 | `config.test.ts` `usa os núcleos acima da menor frequência` | sim |
| C10 | `config.test.ts` `usa 4 threads sem frequências distintas` | sim |
| C11 | `config.test.ts` `liga a reorganização no limite` | sim |
| C12 | `config.test.ts` `desliga a reorganização abaixo do limite` | sim |
| C13 | `config.test.ts` `escolhe o maior contexto que cabe` | sim |
| C14 | `config.test.ts` `calcula o KV pelos metadados` | sim |
| C15 | `config.test.ts` `usa q4_0 quando q8_0 não cabe` | sim |
| C16 | `config.test.ts` `recusa modelo grande demais` | sim |
| C17 | `config.test.ts` `usa valores seguros sem leitura de memória` | sim |
| C18 | `config.test.ts` `usa GPU só com OpenCL carregado` | sim |
| C19 | `context-window.test.ts` `corta turnos completos até a metade` | sim - mas o limite exato de 50% não é testado (sufixo de 900 contra 1024) |
| C20 | `context-window.test.ts` `mantém o ponto de corte` | sim |
| C21 | `context-window.test.ts` `mantém sistema e última mensagem` | sim |
| C22 | `context-window.test.ts` `recusa mensagem longa demais` | sim |
| C23 | `context-notice.test.tsx` `mostra o aviso de corte` | sim - só o componente; a ligação em `chat-screen.tsx:119` existe e não é testada |
| C24 | `context-window.test.ts` `não altera a conversa` | sim |
| C25 | `context-notice.test.tsx` `mostra o texto de mensagem longa` | sim |
| C26 | `engine.test.ts` `grava a conversa anterior antes da nova` | sim |
| C27 | `useCachePersistence.test.ts` `grava em segundo plano` | sim - a montagem em `chat-screen.tsx:21` existe e não é testada |
| C28 | `engine.test.ts` `grava antes de descarregar` | sim |
| C29 | `engine.test.ts` `regrava só com 256 tokens novos` | sim |
| C30 | `report.mjs` `volta após reabrir reaproveita o arquivo`; cenário `runReopened` | sim |
| C31 | `context-cache/store.test.ts` `recusa arquivo incompatível` | sim - a versão do formato (`format`) não é variada |
| C32 | `context-cache/store.test.ts` `apaga arquivo corrompido` | sim |
| C33 | `FileVaultTest.kt` `keepsPreviousFileWhenWriteFails` | sim |
| C34 | `context-cache/store.test.ts` `respeita o limite de 512 MB` | não - o teste fixa a data de modificação à mão; o "uso" só existe em `decryptFile` (Kotlin), que o falso não imita. Despejar por data de gravação passaria |
| C35 | `context-cache/store.test.ts` `não grava com pouco espaço` | sim |
| C36 | `context-cache/store.test.ts` `falha ao gravar não lança erro` | sim |
| C37 | `FileVaultTest.kt` `hidesContentAndRejectsTampering` | sim |
| C38 | `context-cache/store.test.ts` `apaga a cópia temporária` | sim |
| C39 | `context-cache/store.test.ts` `limpa sobras ao iniciar` | sim - chama `clearTemporary()` direto; a chamada em `app/_layout.tsx` não é testada |
| C40 | `context-cache/removal.test.tsx` `apaga com a conversa` | não - apagar durante uma chamada de ferramenta recria o arquivo e o teste segue verde |
| C41 | `context-cache/removal.test.tsx` `apaga com o modelo` | sim |
| C42 | `context-cache/store.test.ts` `usa a pasta de cache` | sim |
| C43 | `report.mjs` `identificador próprio`; cenário `android.mjs` | sim - `package` é a constante do próprio script; `installedAppUnchanged` também é verdadeiro sem o app real (`null === null`) |
| C44 | `report.mjs` `quatro cenários medidos`; cenário `runSession` e `runReopened` | sim |
| C45 | `report.mjs` `mediana de 3 rodadas`; cenário `summarize` e `report.test.ts` `resume as rodadas de cada cenário` | sim |
| C46 | `report.mjs` `temperatura registrada`; cenário todos | sim |
| C47 | `report.mjs` `tempo do app separado`; cenário todos | sim |
| C48 | `scenarios.test.tsx` `usa só conversas fictícias` | sim |
| C49 | `modules.test.ts` `cada responsabilidade tem seu módulo` | sim |
| C50 | `modules.test.ts` `telas importam só pelo index` | sim - importação relativa para dentro de um módulo não é coberta |
| C51 | `modules.test.ts` `há um único tipo Result` | sim |
| C52 | `modules.test.ts` `não há exportação sem uso` | não - qualquer palavra igual em outro arquivo (inclusive teste ou comentário) conta como uso; `export {}`, `enum` e campos sem uso, citados em KVT-52, ficam fora |
| C53 | `bun test tests/unit/shared/ai/tools tests/unit/shared/ai/models` | sim - na árvore de trabalho. No commit `cea080c` a prova aponta para dois arquivos que não existem mais, e o bun os ignora (75 testes, 7 arquivos, nenhum de download) |
| C54 | `engine-prepare.test.ts` `prepara o cache após 1 segundo` | sim |
| C55 | `report.mjs` `mensagem interrompe a preparação`; cenário `runChecks` | não - mede só o tempo até o evento `context`; passa se a preparação já terminou ou nem começou, e não confere tokens aproveitados |
| C56 | `engine-prepare.test.ts` `prepara as ferramentas após a carga` | sim - chama `prepareTools` direto; o efeito em `use-chat.ts` não é testado |
| C57 | walk: log do Gemma 3 no segundo turno | pendente - não há teste; depende da caminhada no aparelho |
| C58 | `scripts/perf/compare-engine.py` sobre `baseline-2026-12-23.txt` | sim - executado: leitura +10,3%, geração +2,9%. A comparação usou `q8_0` e blocos de 128, não a configuração entregue |
| C59 | `engine.test.ts` `recarrega com metade do contexto` | sim - a limpeza do cache citada no critério não é verificada |
| C60 | `report.mjs` `repetir reaproveita a pergunta`; cenário `runChecks` (`repetir`) | sim |
| C61 | `report.mjs` `trocar o raciocínio reaproveita o início`; cenário `runChecks` (`raciocínio`) | não - `cachedTokens > promptTokens` aceita perder quase metade do início igual |
| C62 | `FileVaultTest.kt` `keepsPreviousFileWhenWriteFails` | sim - simula exceção, não processo encerrado |

## Findings

Em ordem de gravidade. "Reproduzido" significa teste descartável em `cea080c`, já apagado.

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| Alta. Cancelar durante uma ferramenta e enviar outra mensagem trava a nova até a ferramenta terminar | Reproduzido. `engine.ts:403-408` espera o pedido cancelado, e `tool-execution.ts:104` não observa o sinal. Com uma ferramenta que não termina, o segundo `generate` não respondeu em 500 ms. No app, o limite é o timeout da ferramenta (30 s por tentativa, com repetições); `handleToolCall` não repassa o sinal | Fazer a espera da ferramenta terminar no `abort` e testar "cancela na ferramenta, envia outra" | cbd4803: engine.test "cancelar durante uma ferramenta libera a próxima mensagem" |
| Alta. Cancelar e reenviar antes de o pedido antigo terminar mistura os dois pedidos | Reproduzido no hook isolado. `useStreamingGeneration.ts:64` e `:85`: o pedido antigo lê o `contentRef` do novo e o salva como o seu "[cancelado]", zera `abortRef`, e o segundo não pode mais ser cancelado. As linhas são anteriores ao diff; a espera nova do motor alarga a sobreposição | Guardar conteúdo e controlador por pedido e só limpar o `abortRef` se ainda for o seu | cbd4803: useStreamingGeneration.test "não mistura a resposta cancelada com a seguinte" |
| Média. Apagar a conversa durante uma chamada de ferramenta recria o cache dela (KVT-40) | Reproduzido. `engine.ts:168` apaga, e a volta seguinte passa por `engine.ts:214`, readota o id e `persistCache` grava de novo o arquivo da conversa apagada | Marcar o id como apagado e não readotá-lo; acrescentar o caso a `removal.test.tsx` | cbd4803: removal.test "apaga a conversa que está usando uma ferramenta" |
| Média. Descarregar ou trocar o modelo no meio da resposta devolve sucesso com texto truncado | Reproduzido: `{"success":true,"text":"half"}`. `engine.ts:127` e `:145` só marcam `wasCancelled`, e `stream.ts:213` só olha `abortSignal`. Por leitura, um `stop` dado enquanto o `llama.rn` ainda formata o chat se perde nesse caminho, e o descarregamento espera a geração inteira | Usar um único sinal de cancelamento no `runStream`, que devolva `ABORTED` e repita o `stop` | cbd4803: engine.test "descarregar no meio da resposta não a dá como completa" |
| Baixa/média. Um `.partial` deixado por app encerrado na gravação sobrevive à conversa apagada (KVT-40, KVT-62) | Reproduzido do lado TypeScript com arquivo simulado. `FileVault.kt:29` cria `<hash>.partial`; `store.ts:176` só apaga o nome exato. O arquivo é criptografado, conta no limite de 512 MB e só some na próxima gravação da mesma conversa, por despejo ou ao remover o modelo | Apagar `*.partial` ao iniciar | cbd4803: store.test "apaga a gravação que o app não terminou" |
| Baixa. Falta de memória depois de uma chamada de ferramenta executa a ferramenta de novo | Só por leitura. `engine.ts:445`: `hasOutput` só conta texto e raciocínio, então o laço inteiro repete e o consentimento pode ser pedido duas vezes | Não repetir depois que uma ferramenta rodou | cbd4803: engine.test "não repete a ferramenta quando falta memória" |
| C4 passa sem que haja cancelamento | `scenarios.ts:248-253` ignora o resultado do pedido cancelado | Exigir `ABORTED` no relatório | cbd4803: C4, `perf:check` exige `ABORTED` |
| C55 passa sem preparação em andamento | `scenarios.ts:240` mede só `waitedMs` | Registrar `interrupted` e os tokens aproveitados e exigir os dois | cbd4803: C55, `perf:check` exige uma espera acima de 100 ms, que só existe com a preparação em andamento |
| C61 aceita reaproveitamento parcial | `report.mjs`: `cachedTokens > promptTokens` | Limitar `promptTokens` à última resposta, à pergunta e a uma folga | cbd4803: C61, limite igual ao do turno seguinte |
| C8, C34, C40 e C52 têm testes mais frouxos que o critério | Ver as linhas acima | C8: citar `DeviceInfoTest`; C34: testar o toque de uso; C40: caso da ferramenta; C52: conferir importações em vez de palavras | cbd4803: C8 cita DeviceInfoTest; C34 e C40 têm casos novos; C52 confere importações |
| A correção da prova de C53 não está commitada | `git diff` de `tasks.md`; no commit `cea080c` os testes de download ficam fora e a prova passa | Commitar antes de gerar `proofs.md` | cbd4803: C53, no commit da evidência |

Exemplos próprios que passaram: sufixo com exatamente 50% do contexto é mantido (KVT-19), lista vazia em `fitMessages`, três núcleos iguais dão 3 threads (KVT-10) e 32 núcleos rápidos dão 32 (KVT-09).
