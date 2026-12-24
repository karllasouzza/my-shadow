# Cache KV em camadas Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/ai-kv-cache-tiers/design.md`
**Status**: In Progress
**Início sem aprovação da lista**: a Karlla pediu "dispare a implementação" e aprovou a spec ("perfeito, aprovo"), mas ainda não comentou esta lista. O trabalho começou por ser local e fácil de desfazer. A linha de aprovação fica em branco até ela responder.
**Build**: `npx tsc --noEmit`
**Run unit**: `env -u CLAUDECODE bun test --isolate tests/unit/shared/ai tests/unit/features tests/unit/perf`
**Run android**: `cd android && ./gradlew :ai-native:testReleaseUnitTest --rerun`
**Run perf**: `bun run perf:check`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `docs/TESTING.md`, `bunfig.toml`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Motor, configuração, corte e cache em TypeScript | unit | Todos os ramos; um teste por critério | `tests/unit/shared/ai/**/*.test.ts` | `bun test --isolate tests/unit/shared/ai` |
| Hooks e avisos do chat | unit | Um teste por critério | `tests/unit/features/**/*.test.ts` | `bun test --isolate tests/unit/features` |
| Criptografia em Kotlin | unit | Ida e volta, adulteração e falha de gravação | `modules/ai-native/android/src/test/**` | `./gradlew :ai-native:testReleaseUnitTest` |
| Comportamento do motor nativo | medição no aparelho | Os quatro cenários e a igualdade de texto | `scripts/perf/` | `bun run perf:android` |
| Dependências, leitura de memória e regra de lint | none | Só o gate de build | - | gate de build |

## Gate Check Commands

> Generated from codebase - confirm before Execute. O PR 182 começa com 3 testes falhando (2 em `whisper-*`, 1 em `realtime.property`). Nenhum outro pode falhar.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | Tarefas com testes em TypeScript | `bun test --isolate tests/unit/shared/ai tests/unit/features` |
| Full | Tarefas com Kotlin ou medição | Quick, mais `./gradlew :ai-native:testReleaseUnitTest` |
| Build | Fim de fase e tarefas sem teste | `npx tsc --noEmit`, `npx eslint` nos arquivos alterados e `bun run test` |

---

## Execution Plan

### Phase 1: Base e aparelho real

```
T1 → T2 → T3
```

### Phase 2: Cache na RAM e conversas longas

```
T3 → T4 → T5 → T6 → T7
```

### Phase 3: Cache em arquivo

```
T7 → T8 → T9 → T10 → T11 → T12
```

### Phase 4: Medição no aparelho

```
T12 → T13 → T14
```

### Phase 5: Preparação entre mensagens

```
T14 → T15
```

### Phase 6: Organização dos módulos

```
T15 → T16 → T17 → T18
```

---

## Task Breakdown

### T1: Atualizar o llama.rn para 0.13.0

**What**: Atualizar o llama.rn para 0.13.0.
**Where**: `package.json`
**Depends on**: None
**Reuses**: bun.lock
**Requirement**: KVT-57, KVT-58

**Done when**:

- [x] `node_modules/llama.rn` em 0.13.0 com as bibliotecas Android baixadas
- [x] Tipos sem erro e nenhum teste novo falhando
- [x] Gate `build` passa sem falhas novas

**Tests**: none
**Gate**: build

**Commit**: `build(deps): atualiza llama.rn para 0.13.0`

---

### T2: Ler memória disponível e frequência dos núcleos

**What**: Ler memória disponível e frequência dos núcleos.
**Where**: `modules/ai-native/android/src/main/java/expo/modules/ainative/AiNativeModule.kt`
**Depends on**: T1
**Reuses**: API de módulos do Expo
**Requirement**: KVT-08

**Done when**:

- [x] Módulo local compila na versão release
- [x] Sem o módulo (iOS ou teste), as funções devolvem `null` e lista vazia
- [x] Gate `build` passa sem falhas novas

**Tests**: none
**Gate**: build

**Commit**: `feat(ai): lê memória e núcleos reais no Android`

---

### T3: Calcular threads, contexto e tipo do KV

**What**: Calcular threads, contexto e tipo do KV.
**Where**: `shared/ai/text-generation/config.ts`
**Depends on**: T2
**Reuses**: validateContextConfig
**Requirement**: KVT-08, KVT-09, KVT-10, KVT-11, KVT-12, KVT-13, KVT-14, KVT-15, KVT-16, KVT-17, KVT-18

**Done when**:

- [x] Funções puras cobrem KVT-08 a KVT-18
- [x] Limites exatos testados dos dois lados
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ai): configura o motor pelo aparelho real`

---

### T4: Gerar pelo modo comum e informar o cache

**What**: Gerar pelo modo comum e informar o cache.
**Where**: `shared/ai/text-generation/stream.ts`
**Depends on**: T3
**Reuses**: processTokenChunk
**Requirement**: KVT-02, KVT-03, KVT-07

**Done when**:

- [x] Usa `context.completion` e `stopCompletion`
- [x] `cachedTokens` e `promptTokens` vêm das medidas nativas
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `perf(ai): reaproveita o cache entre mensagens`

---

### T5: Recusar pedidos simultâneos e limpar o cache na falta de memória

**What**: Recusar pedidos simultâneos e limpar o cache na falta de memória.
**Where**: `shared/ai/text-generation/engine.ts`
**Depends on**: T4
**Reuses**: oom-recovery
**Requirement**: KVT-01, KVT-04, KVT-05, KVT-06, KVT-59, KVT-60, KVT-61

**Done when**:

- [x] Segundo pedido devolve `BUSY`
- [x] Sem `parallel` no motor
- [x] Falta de memória recarrega com metade do contexto, mínimo 512
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `fix(ai): protege o cache de pedidos simultâneos`

---

### T6: Cortar conversas longas em um ponto estável

**What**: Cortar conversas longas em um ponto estável.
**Where**: `shared/ai/text-generation/context-window.ts`
**Depends on**: T5
**Reuses**: Message
**Requirement**: KVT-19, KVT-20, KVT-21, KVT-22, KVT-24

**Done when**:

- [x] Corte até 50% do contexto, por turnos completos
- [x] Mesmo corte enquanto couber
- [x] Lista de entrada não muda
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ai): limita a conversa ao contexto do modelo`

---

### T7: Mostrar o aviso de corte e de mensagem longa

**What**: Mostrar o aviso de corte e de mensagem longa.
**Where**: `features/chat/components/context-notice.tsx`
**Depends on**: T6
**Reuses**: Text e ErrorBubble
**Requirement**: KVT-23, KVT-25

**Done when**:

- [x] Aviso aparece só com corte maior que zero
- [x] Textos iguais aos da spec
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(chat): avisa quando mensagens saem do contexto`

---

### T8: Criptografar e abrir arquivos grandes

**What**: Criptografar e abrir arquivos grandes.
**Where**: `modules/ai-native/android/src/main/java/expo/modules/ainative/FileVault.kt`
**Depends on**: T7
**Reuses**: Android Keystore
**Requirement**: KVT-33, KVT-37

**Done when**:

- [x] Ida e volta devolve bytes iguais em arquivos de 0, 1 e 64 MB
- [x] Bloco alterado, trocado ou faltando é recusado
- [x] Gate `full` passa sem falhas novas

**Tests**: unit
**Gate**: full

**Commit**: `feat(ai): criptografa arquivos do cache`

---

### T9: Guardar e restaurar caches em arquivo

**What**: Guardar e restaurar caches em arquivo.
**Where**: `shared/ai/context-cache/store.ts`
**Depends on**: T8
**Reuses**: expo-file-system
**Requirement**: KVT-31, KVT-32, KVT-34, KVT-35, KVT-36, KVT-38, KVT-39, KVT-42, KVT-62

**Done when**:

- [x] Validade, limite de 512 MB e espaço mínimo de 1 GB testados
- [x] Cópia temporária some em sucesso e em erro
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ai): guarda o cache das conversas em arquivo`

---

### T10: Trocar de conversa pelo arquivo

**What**: Trocar de conversa pelo arquivo.
**Where**: `shared/ai/text-generation/engine.ts`
**Depends on**: T9
**Reuses**: loadQueue
**Requirement**: KVT-26, KVT-27, KVT-28, KVT-29, KVT-30

**Done when**:

- [x] Grava a anterior antes de restaurar a nova
- [x] Não regrava com menos de 256 tokens novos
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ai): restaura o cache ao trocar de conversa`

---

### T11: Gravar o cache quando o app sai da tela

**What**: Gravar o cache quando o app sai da tela.
**Where**: `features/chat/view-model/hooks/useCachePersistence.ts`
**Depends on**: T10
**Reuses**: AppState
**Requirement**: KVT-27

**Done when**:

- [x] Grava em `background` sem geração em andamento
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(chat): grava o cache ao sair do app`

---

### T12: Apagar o cache com a conversa e com o modelo

**What**: Apagar o cache com a conversa e com o modelo.
**Where**: `shared/ai/context-cache/index.ts`
**Depends on**: T11
**Reuses**: use-history e manager
**Requirement**: KVT-40, KVT-41

**Done when**:

- [x] Apagar conversa ou modelo remove os arquivos e limpa a RAM
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ai): apaga o cache junto com a conversa`

---

### T13: Medir os quatro cenários no app

**What**: Medir os quatro cenários no app.
**Where**: `app/perf.tsx`
**Depends on**: T12
**Reuses**: getTextEngine
**Requirement**: KVT-43, KVT-44, KVT-46, KVT-47, KVT-48

**Done when**:

- [x] Rota só existe com o identificador `.perf`
- [x] Só usa conversas fictícias
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(perf): mede o motor dentro do app`

---

### T14: Rodar a medição com um comando

**What**: Rodar a medição com um comando.
**Where**: `scripts/perf/android.mjs`
**Depends on**: T13
**Reuses**: adb
**Requirement**: KVT-43, KVT-44, KVT-45, KVT-46

**Done when**:

- [x] `bun run perf:android` grava o JSON com a mediana de 3 rodadas
- [x] Confere que o app instalado não mudou
- [x] Gate `full` passa sem falhas novas

**Tests**: unit
**Gate**: full

**Commit**: `feat(perf): compara versões com um comando`

---

### T15: Preparar o cache entre mensagens

**What**: Preparar o cache entre mensagens.
**Where**: `shared/ai/text-generation/engine.ts`
**Depends on**: T14
**Reuses**: completion com n_predict 0
**Requirement**: KVT-54, KVT-55, KVT-56

**Done when**:

- [ ] Preparação começa após 1 s e é interrompida por um pedido
- [ ] Definições de ferramentas ficam no cache após a carga
- [ ] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `perf(ai): prepara o cache enquanto a pessoa lê`

---

### T16: Unificar o tipo Result e os códigos de erro

**What**: Unificar o tipo Result e os códigos de erro.
**Where**: `shared/utils/app-error.ts`
**Depends on**: T15
**Reuses**: Result
**Requirement**: KVT-51

**Done when**:

- [ ] Nenhum outro tipo `Result` em `shared/ai`
- [ ] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `refactor(ai): unifica Result e códigos de erro`

---

### T17: Separar downloads e ciclo de vida dos modelos

**What**: Separar downloads e ciclo de vida dos modelos.
**Where**: `shared/ai/models/index.ts`
**Depends on**: T16
**Reuses**: manager e model-loader
**Requirement**: KVT-49, KVT-53

**Done when**:

- [ ] Downloads, carga e catálogo em arquivos próprios
- [ ] Testes de voz, ferramentas e download com as mesmas verificações
- [ ] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `refactor(ai): separa downloads e carga de modelos`

---

### T18: Importar cada módulo pelo index e remover sobras

**What**: Importar cada módulo pelo index e remover sobras.
**Where**: `eslint.config.js`
**Depends on**: T17
**Reuses**: no-restricted-imports
**Requirement**: KVT-50, KVT-52

**Done when**:

- [ ] Regra de lint recusa importação interna
- [ ] Funções sem uso removidas de `shared/device.ts` e `shared/ai`
- [ ] Gate `build` passa sem falhas novas

**Tests**: none
**Gate**: build

**Commit**: `refactor(ai): fecha os limites dos módulos`

---

## Checks

**C1** - No turno seguinte, os tokens avaliados não passam dos da última resposta, da mensagem nova e mais 32 (KVT-01)
Proof: run perf | ✓ turno seguinte avalia só o que é novo

**C2** - A segunda volta de ferramenta reaproveita todo o início igual (KVT-02)
Proof: run perf | ✓ ferramenta reaproveita o pedido anterior

**C3** - `CompletionTimings` traz `cachedTokens` e `promptTokens` (KVT-03)
Proof: run unit | (pass) stream > informa tokens reaproveitados e avaliados

**C4** - Após cancelar, o texto com temperatura 0 é igual ao de quando nada é cancelado (KVT-04)
Proof: run perf | ✓ cancelar não muda a resposta seguinte

**C5** - Um segundo pedido devolve `BUSY` e o primeiro termina normalmente (KVT-05)
Proof: run unit | (pass) TextEngine > recusa pedido simultâneo com BUSY

**C6** - O app usa o llama.rn 0.13.0 ou mais novo, então a limpeza para Gemma não se aplica (KVT-06)
Proof: `node -e "const v=require('llama.rn/package.json').version;process.exit(v.localeCompare('0.13.0',undefined,{numeric:true})<0?1:0)"`

**C7** - O motor não usa o modo paralelo (KVT-07)
Proof: run unit | (pass) TextEngine > gera sem o modo paralelo

**C8** - A memória disponível vem de `MemAvailable` (KVT-08)
Proof: run unit | (pass) config > usa a memória disponível do sistema

**C9** - 2 núcleos rápidos e 6 lentos resultam em 2 threads (KVT-09)
Proof: run unit | (pass) config > usa os núcleos acima da menor frequência

**C10** - Sem frequências, ou todas iguais, são 4 threads ou o total de núcleos (KVT-10)
Proof: run unit | (pass) config > usa 4 threads sem frequências distintas

**C11** - A reorganização liga exatamente no limite de memória (KVT-11)
Proof: run unit | (pass) config > liga a reorganização no limite

**C12** - Um byte abaixo do limite, a reorganização fica desligada (KVT-12)
Proof: run unit | (pass) config > desliga a reorganização abaixo do limite

**C13** - O contexto é o maior múltiplo de 256 que cabe, entre 1.024 e 4.096, com KV de até 256 MB ou um quinto da sobra (KVT-13)
Proof: run unit | (pass) config > escolhe o maior contexto que cabe

**C14** - O Qwen3 0.6B resulta em 60.928 bytes de KV por token em `q8_0` (KVT-14)
Proof: run unit | (pass) config > calcula o KV pelos metadados

**C15** - Sem espaço para 1.024 tokens em `f16` usa `q8_0`, e sem espaço nele usa `q4_0` (KVT-15)
Proof: run unit | (pass) config > usa q4_0 quando q8_0 não cabe

**C16** - Modelo acima do limite da RAM total devolve `INSUFFICIENT_MEMORY` (KVT-16)
Proof: run unit | (pass) config > recusa modelo grande demais

**C17** - Sem leitura de memória, usa 1.024 tokens sem reorganização (KVT-17)
Proof: run unit | (pass) config > usa valores seguros sem leitura de memória

**C18** - A GPU só é usada com a biblioteca OpenCL carregada (KVT-18)
Proof: run unit | (pass) config > usa GPU só com OpenCL carregado

**C19** - Passando do contexto, a conversa cai para até 50% dele, em turnos completos (KVT-19)
Proof: run unit | (pass) context-window > corta turnos completos até a metade

**C20** - O corte fica igual enquanto a conversa cabe (KVT-20)
Proof: run unit | (pass) context-window > mantém o ponto de corte

**C21** - Instruções de sistema e última mensagem sempre ficam (KVT-21)
Proof: run unit | (pass) context-window > mantém sistema e última mensagem

**C22** - Uma mensagem maior que o contexto devolve `MESSAGE_TOO_LONG` (KVT-22)
Proof: run unit | (pass) context-window > recusa mensagem longa demais

**C23** - A conversa mostra o aviso de mensagens antigas (KVT-23)
Proof: run unit | (pass) context-notice > mostra o aviso de corte

**C24** - As mensagens salvas não mudam com o corte (KVT-24)
Proof: run unit | (pass) context-window > não altera a conversa

**C25** - A conversa mostra o texto de mensagem longa demais (KVT-25)
Proof: run unit | (pass) context-notice > mostra o texto de mensagem longa

**C26** - Trocar de conversa grava a anterior antes de restaurar a nova (KVT-26)
Proof: run unit | (pass) TextEngine > grava a conversa anterior antes da nova

**C27** - Ir para segundo plano sem geração grava o cache (KVT-27)
Proof: run unit | (pass) useCachePersistence > grava em segundo plano

**C28** - Descarregar o modelo grava o cache antes de liberar (KVT-28)
Proof: run unit | (pass) TextEngine > grava antes de descarregar

**C29** - Com 255 tokens novos não regrava; com 256 regrava (KVT-29)
Proof: run unit | (pass) TextEngine > regrava só com 256 tokens novos

**C30** - Voltar a uma conversa carrega o arquivo antes de avaliar (KVT-30)
Proof: run perf | ✓ volta após reabrir reaproveita o arquivo

**C31** - Qualquer diferença de modelo, tamanho, KV, versão ou contexto invalida o arquivo (KVT-31)
Proof: run unit | (pass) context-cache > recusa arquivo incompatível

**C32** - Arquivo corrompido é apagado e a resposta sai (KVT-32)
Proof: run unit | (pass) context-cache > apaga arquivo corrompido

**C33** - A gravação usa temporário e renomeação (KVT-33)
Proof: run android | FileVaultTest > keepsPreviousFileWhenWriteFails PASSED

**C34** - Acima de 512 MB, saem os usados há mais tempo (KVT-34)
Proof: run unit | (pass) context-cache > respeita o limite de 512 MB

**C35** - Com menos de 1 GB livre, não grava (KVT-35)
Proof: run unit | (pass) context-cache > não grava com pouco espaço

**C36** - Falha na gravação não interrompe a conversa (KVT-36)
Proof: run unit | (pass) context-cache > falha ao gravar não lança erro

**C37** - O arquivo não contém o texto original e um bloco alterado é recusado (KVT-37)
Proof: run android | FileVaultTest > hidesContentAndRejectsTampering PASSED

**C38** - A cópia temporária some em sucesso e em erro (KVT-38)
Proof: run unit | (pass) context-cache > apaga a cópia temporária

**C39** - Ao iniciar, cópias temporárias antigas somem (KVT-39)
Proof: run unit | (pass) context-cache > limpa sobras ao iniciar

**C40** - Apagar a conversa remove o arquivo e limpa a RAM (KVT-40)
Proof: run unit | (pass) context-cache > apaga com a conversa

**C41** - Remover o modelo apaga os caches dele (KVT-41)
Proof: run unit | (pass) context-cache > apaga com o modelo

**C42** - Os arquivos ficam na pasta de cache (KVT-42)
Proof: run unit | (pass) context-cache > usa a pasta de cache

**C43** - A versão de teste usa `com.myshadow.app.perf` (KVT-43)
Proof: run perf | ✓ identificador próprio

**C44** - Os quatro cenários são medidos (KVT-44)
Proof: run perf | ✓ quatro cenários medidos

**C45** - O JSON traz a mediana de 3 rodadas de cada medida (KVT-45)
Proof: run perf | ✓ mediana de 3 rodadas

**C46** - O JSON traz a temperatura no início e no fim (KVT-46)
Proof: run perf | ✓ temperatura registrada

**C47** - O tempo do motor aparece separado do tempo do app (KVT-47)
Proof: run perf | ✓ tempo do app separado

**C48** - Só há conversas fictícias na versão de teste (KVT-48)
Proof: run unit | (pass) perf > usa só conversas fictícias

**C49** - Cada responsabilidade tem seu módulo (KVT-49)
Proof: run unit | (pass) modules > cada responsabilidade tem seu módulo

**C50** - Importar um arquivo interno de um módulo falha no lint (KVT-50)
Proof: run unit | (pass) modules > telas importam só pelo index

**C51** - Há um único tipo `Result` (KVT-51)
Proof: run unit | (pass) modules > há um único tipo Result

**C52** - Não há exportação sem uso em `shared/ai` e `shared/device.ts` (KVT-52)
Proof: run unit | (pass) modules > não há exportação sem uso

**C53** - Os testes de voz, ferramentas e downloads continuam passando (KVT-53)
Proof: `bun test --isolate tests/unit/shared/ai/tools tests/unit/shared/ai/manager.property.test.ts tests/unit/shared/ai/model-loader.test.ts`

**C54** - Um segundo após a resposta, a última resposta é preparada (KVT-54)
Proof: run unit | (pass) TextEngine > prepara o cache após 1 segundo

**C55** - Uma mensagem interrompe a preparação em até 1,2 s (KVT-55)
Proof: run perf | ✓ mensagem interrompe a preparação

**C56** - Após a carga, as definições das ferramentas ficam no cache (KVT-56)
Proof: run unit | (pass) TextEngine > prepara as ferramentas após a carga

**C57** - O Gemma 3 reaproveita o cache (KVT-57)
Proof: walk - o log do Gemma 3 mostra `cachedTokens` maior que zero no segundo turno

**C58** - A 0.13.0 não piora mais de 5% em relação à 0.12.0-rc.9 (KVT-58)
Proof: `python3 scripts/perf/compare-engine.py .specs/features/ai-kv-cache-tiers/evidence/baseline-2026-12-23.txt`

**C59** - Falta de memória limpa o cache e recarrega com metade do contexto (KVT-59)
Proof: run unit | (pass) TextEngine > recarrega com metade do contexto

**C60** - Repetir a mensagem reaproveita até o início da resposta (KVT-60)
Proof: run perf | ✓ repetir reaproveita a pergunta

**C61** - Trocar o raciocínio reaproveita os tokens iguais (KVT-61)
Proof: run perf | ✓ trocar o raciocínio reaproveita o início

**C62** - Encerrar o app durante a gravação mantém o arquivo anterior (KVT-62)
Proof: run android | FileVaultTest > keepsPreviousFileWhenWriteFails PASSED

---

## Handoff

**Settled mid-build:** ajustes de KVT-04, KVT-13, KVT-15 e KVT-55 na seção "Ajustes depois da medição no app" da spec. Sem arquivo salvo, a troca de conversa mantém a RAM, porque o início com as ferramentas é comum às conversas (KVT-32 limpa só quando o arquivo é inválido)
**Dispatched:** none
**Walked:** none

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6
```

Seis fases, 18 tarefas, em sequência. A medição (Phase 4) vem antes da reorganização (Phase 6), para que os números comparem só o que muda o desempenho.
