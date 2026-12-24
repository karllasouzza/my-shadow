# ai-kv-cache-tiers proofs

**HEAD**: 436d3f3
**Tree**: dirty - docs/ROADMAP-DETAILED.md, docs/ROADMAP-SHARED-REFACTOR.md, docs/roadmap/
**Shell**: /bin/sh
**Result**: 62 pass, 2 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run perf / ✓ turno seguinte avalia só o que é novo` | pass |
| C2 | `run perf / ✓ ferramenta reaproveita o pedido anterior` | pass |
| C3 | `run unit / (pass) stream > informa tokens reaproveitados e avaliados` | pass |
| C4 | `run perf / ✓ cancelar não muda a resposta seguinte` | pass |
| C5 | `run unit / (pass) TextEngine > recusa pedido simultâneo com BUSY` | pass |
| C6 | `node -e "const v=require('llama.rn/package.json').version;process.exit(v.localeCompare('0.13.0',undefined,{num` | pass |
| C7 | `run unit / (pass) TextEngine > gera sem o modo paralelo` | pass |
| C8 | `run android / DeviceInfoTest > readsAvailableMemoryInBytes PASSED` | pass |
| C9 | `run unit / (pass) config > usa os núcleos acima da menor frequência` | pass |
| C10 | `run unit / (pass) config > usa 4 threads sem frequências distintas` | pass |
| C11 | `run unit / (pass) config > liga a reorganização no limite` | pass |
| C12 | `run unit / (pass) config > desliga a reorganização abaixo do limite` | pass |
| C13 | `run unit / (pass) config > escolhe o maior contexto que cabe` | pass |
| C14 | `run unit / (pass) config > calcula o KV pelos metadados` | pass |
| C15 | `run unit / (pass) config > usa q4_0 quando q8_0 não cabe` | pass |
| C16 | `run unit / (pass) config > recusa modelo grande demais` | pass |
| C17 | `run unit / (pass) config > usa valores seguros sem leitura de memória` | pass |
| C18 | `run unit / (pass) config > usa GPU só com OpenCL carregado` | pass |
| C19 | `run unit / (pass) context-window > corta turnos completos até a metade` | pass |
| C20 | `run unit / (pass) context-window > mantém o ponto de corte` | pass |
| C21 | `run unit / (pass) context-window > mantém sistema e última mensagem` | pass |
| C22 | `run unit / (pass) context-window > recusa mensagem longa demais` | pass |
| C23 | `run unit / (pass) context-notice > mostra o aviso de corte` | pass |
| C24 | `run unit / (pass) context-window > não altera a conversa` | pass |
| C25 | `run unit / (pass) context-notice > mostra o texto de mensagem longa` | pass |
| C26 | `run unit / (pass) TextEngine > grava a conversa anterior antes da nova` | pass |
| C27 | `run unit / (pass) useCachePersistence > grava em segundo plano` | pass |
| C28 | `run unit / (pass) TextEngine > grava antes de descarregar` | pass |
| C29 | `run unit / (pass) TextEngine > regrava só com 256 tokens novos` | pass |
| C30 | `run perf / ✓ volta após reabrir reaproveita o arquivo` | pass |
| C31 | `run unit / (pass) context-cache > recusa arquivo incompatível` | pass |
| C32 | `run unit / (pass) context-cache > apaga arquivo corrompido` | pass |
| C33 | `run android / FileVaultTest > keepsPreviousFileWhenWriteFails PASSED` | pass |
| C34 | `run unit / (pass) context-cache > respeita o limite de 512 MB` | pass |
| C35 | `run unit / (pass) context-cache > não grava com pouco espaço` | pass |
| C36 | `run unit / (pass) context-cache > falha ao gravar não lança erro` | pass |
| C37 | `run android / FileVaultTest > hidesContentAndRejectsTampering PASSED` | pass |
| C38 | `run unit / (pass) context-cache > apaga a cópia temporária` | pass |
| C39 | `run unit / (pass) context-cache > limpa sobras ao iniciar` | pass |
| C40 | `run unit / (pass) context-cache > apaga com a conversa` | pass |
| C41 | `run unit / (pass) context-cache > apaga com o modelo` | pass |
| C42 | `run unit / (pass) context-cache > usa a pasta de cache` | pass |
| C43 | `run perf / ✓ identificador próprio` | pass |
| C44 | `run perf / ✓ quatro cenários medidos` | pass |
| C45 | `run perf / ✓ mediana de 3 rodadas` | pass |
| C46 | `run perf / ✓ temperatura registrada` | pass |
| C47 | `run perf / ✓ tempo do app separado` | pass |
| C48 | `run unit / (pass) perf > usa só conversas fictícias` | pass |
| C49 | `run unit / (pass) modules > cada responsabilidade tem seu módulo` | pass |
| C50 | `run unit / (pass) modules > telas importam só pelo index` | pass |
| C51 | `run unit / (pass) modules > há um único tipo Result` | pass |
| C52 | `run unit / (pass) modules > não há exportação sem uso` | pass |
| C53 | `bun test --isolate tests/unit/shared/ai/tools tests/unit/shared/ai/models` | pass |
| C54 | `run unit / (pass) TextEngine > prepara o cache após 1 segundo` | pass |
| C55 | `run perf / ✓ mensagem interrompe a preparação` | pass |
| C56 | `run unit / (pass) TextEngine > prepara as ferramentas após a carga` | pass |
| C57 | `walk - o log do Gemma 3 mostra cachedTokens maior que zero no segundo turno` | **no Walked line names C57** |
| C58 | `python3 scripts/perf/compare-engine.py .specs/features/ai-kv-cache-tiers/evidence/baseline-2026-12-23.txt` | pass |
| C59 | `run unit / (pass) TextEngine > recarrega com metade do contexto` | pass |
| C60 | `run perf / ✓ repetir reaproveita a pergunta` | pass |
| C61 | `run perf / ✓ trocar o raciocínio reaproveita o início` | pass |
| C62 | `run android / FileVaultTest > keepsPreviousFileWhenWriteFails PASSED` | pass |
| Run unit | `env -u CLAUDECODE bun test --isolate tests/unit/shared/ai tests/unit/features tests/unit/perf` | **fail** - exit 1 |
| Build | `npx tsc --noEmit` | pass |

## Output

`Run perf` - exit 0

```
✓ mediana de 3 rodadas
    3 rodadas
✓ temperatura registrada
    41 °C a 41 °C
✓ tempo do app separado
    22 ms fora do motor no turno seguinte
✓ repetir reaproveita a pergunta
    1 avaliados
✓ trocar o raciocínio reaproveita o início
    224 reaproveitados
✓ mensagem interrompe a preparação
    729 ms de espera
✓ metas de tempo e velocidade
    2991 ms, 2345 ms, 23.1 tok/s
$ node scripts/perf/check.mjs
```

`Run unit` - exit 1

```
 shared/ai/tools/registry.ts                              |  100.00 |   88.89 | 10
 shared/ai/tools/types.ts                                 |  100.00 |  100.00 | 
 shared/ai/tools/utils/html-parser.ts                     |   87.50 |   80.83 | 54,131-136,141-156,213-226
 shared/ai/tools/utils/url-validator.ts                   |  100.00 |  100.00 | 
 shared/device.ts                                         |  100.00 |  100.00 | 
 shared/random-id.ts                                      |    0.00 |   75.00 | 
 shared/utils/app-error.ts                                |   57.14 |   72.97 | 96-98,105-107,114-117
 tests/helpers/file-system.ts                             |   93.33 |   95.56 | 12-13
 tests/setup.ts                                           |  100.00 |  100.00 | 
----------------------------------------------------------|---------|---------|-------------------

 295 pass
 3 fail
 8489 expect() calls
Ran 298 tests across 44 files. [13.37s]
```

`Run android` - exit 0

```

FileVaultTest > rejectsAnotherKey PASSED

FileVaultTest > marksAsUsedWhenRead PASSED

[Incubating] Problems report is available at: file:///home/karlla/projects/me/my-shadow/android/build/reports/problems/problems-report.html

Deprecated Gradle features were used in this build, making it incompatible with Gradle 10.

You can use '--warning-mode all' to show the individual deprecation warnings and determine if they come from your own scripts or plugins.

For more on this, please refer to https://docs.gradle.org/9.0.0/userguide/command_line_interface.html#sec:command_line_warnings in the Gradle documentation.

BUILD SUCCESSFUL in 21s
75 actionable tasks: 2 executed, 73 up-to-date
```

`node -e "const v=require('llama.rn/package.json').version;process.exit(v.localeCompare('0.13.0',undefined,{num` - exit 0

```
(no output)
```

`bun test --isolate tests/unit/shared/ai/tools tests/unit/shared/ai/models` - exit 0

```
 shared/ai/tools/executor.ts                 |   75.00 |   72.97 | 32-37,46-48,74-80,84,90,94
 shared/ai/tools/handlers/fetch-url.ts       |   68.18 |   66.19 | 54-62,64,66,104-111,122-125,129,133-136,147-164,173,184-185,208-213,218-220,224-234,246-247
 shared/ai/tools/handlers/web-search.ts      |  100.00 |   83.78 | 71-79,96-103,163-165,178-181
 shared/ai/tools/registry.ts                 |  100.00 |   88.89 | 10
 shared/ai/tools/types.ts                    |  100.00 |  100.00 | 
 shared/ai/tools/utils/html-parser.ts        |   87.50 |   80.83 | 54,131-136,141-156,213-226
 shared/ai/tools/utils/url-validator.ts      |  100.00 |  100.00 | 
 shared/utils/app-error.ts                   |   42.86 |   47.22 | 81-89,96-98,105-107,114-117
 tests/setup.ts                              |  100.00 |  100.00 | 
---------------------------------------------|---------|---------|-------------------

 96 pass
 0 fail
 2716 expect() calls
Ran 96 tests across 11 files. [514.00ms]
```

`python3 scripts/perf/compare-engine.py .specs/features/ai-kv-cache-tiers/evidence/baseline-2026-12-23.txt` - exit 0

```
leitura: 83.5 -> 92.1 tok/s (+10.3%)
geração: 27.2 -> 28.0 tok/s (+2.9%)
```
