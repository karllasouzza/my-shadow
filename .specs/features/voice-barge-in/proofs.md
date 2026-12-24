# voice-barge-in proofs

**HEAD**: bf6fdbe
**Tree**: dirty - docs/ROADMAP-DETAILED.md, docs/ROADMAP-SHARED-REFACTOR.md, docs/roadmap/
**Shell**: /bin/sh
**Result**: 16 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run voz / (pass) microphone > usa a gravação com cancelamento de eco quando pedida (INT-01)` | pass |
| C2 | `run voz / (pass) falar por cima da Sombra > silencia ao ouvir uma voz, antes de entender (INT-02)` | pass |
| C3 | `run voz / (pass) falar por cima da Sombra > cancela assim que entende uma palavra, sem esperar o fim (INT-03)` | pass |
| C4 | `run voz / (pass) falar por cima da Sombra > cancela e responde ao que a pessoa disse (INT-03, INT-04)` | pass |
| C5 | `run voz / (pass) falar por cima da Sombra > retoma quando era um ruído de máquina (INT-05)` | pass |
| C6 | `run voz / (pass) microphone > não conta o silêncio enquanto a Sombra fala (INT-06)` | pass |
| C7 | `run voz / (pass) voice-screens > troca Interromper por Pausar onde dá para falar por cima (INT-07, INT-08)` | pass |
| C8 | `run voz / (pass) falar por cima da Sombra > sem cancelamento de eco, só ouve depois que ela termina (INT-08)` | pass |
| C9 | `run voz / (pass) microphone > fecha quando a conversa para enquanto ele abre (INT-09)` | pass |
| C10 | `run voz / (pass) voice-screens > abre a voz em Pensar em voz alta comigo (INT-10)` | pass |
| C11 | `run voz / (pass) voice-screens > encerra ao lado de pausar (INT-11)` | pass |
| C12 | `run voz / (pass) microphone > desligado pela pessoa > não fica gravando quando é desligado enquanto abre (INT-` | pass |
| C13 | `run voz / (pass) microphone > desligado pela pessoa > para de gravar e volta na mesma escuta (INT-12, INT-13)` | pass |
| C14 | `run voz / (pass) falar por cima da Sombra > continua a fala do mesmo ponto depois de pausar (INT-14)` | pass |
| C15 | `run voz / (pass) falar por cima da Sombra > pausa no mesmo ponto quando a pessoa pede (INT-15)` | pass |
| Build | `npx tsc --noEmit` | pass |

## Output

`Run voz` - exit 0

```
 shared/memory/text.ts                       |    0.00 |   36.17 | 1-7,46-57,62-65,70-77
 shared/safety/health.ts                     |  100.00 |  100.00 | 
 shared/safety/help.ts                       |  100.00 |  100.00 | 
 shared/safety/index.ts                      |  100.00 |   92.11 | 58-60
 shared/safety/normalize.ts                  |  100.00 |   97.50 | 50-51
 shared/safety/patterns.ts                   |  100.00 |  100.00 | 
 tests/helpers/file-system.ts                |    0.00 |   33.87 | 9-12,16-27,30,33,36-37,44-48,54,57-63,68-75
 tests/helpers/native.ts                     |    0.00 |   36.13 | 40-43,46-48,51-52,55-79,94-115,123-124,136-153
 tests/setup.ts                              |    0.00 |   21.05 | 12-19,23-31,40-47,51-55,60-62,66-79,85-96
---------------------------------------------|---------|---------|-------------------

 168 pass
 0 fail
 591 expect() calls
Ran 168 tests across 18 files. [13.48s]
```
