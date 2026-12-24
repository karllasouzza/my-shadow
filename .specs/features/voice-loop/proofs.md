# voice-loop proofs

**HEAD**: 56b1c6a
**Tree**: dirty - docs/ROADMAP-DETAILED.md, docs/ROADMAP-SHARED-REFACTOR.md, docs/roadmap/
**Shell**: /bin/sh
**Result**: 58 pass, 3 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `! grep -rn "expo-speech" app features shared package.json` | pass |
| C2 | `run unit / (pass) live-voice-session > fala a primeira frase com a resposta ainda sendo escrita` | pass |
| C3 | `run unit / (pass) speaker > gera a próxima frase enquanto a atual toca` | pass |
| C4 | `run unit / (pass) speaker > mantém a ordem quando a segunda fica pronta antes` | pass |
| C5 | `run voz / ✓ para o som em até 300 ms` | pass |
| C6 | `run unit / (pass) live-voice-session > pausa e avisa quando não consegue falar` | pass |
| C7 | `run unit / (pass) speech > usa e guarda a voz escolhida` | pass |
| C8 | `run unit / (pass) voice-sample > toca uma frase curta com a voz tocada` | pass |
| C9 | `run unit / (pass) spoken-numbers > escreve por extenso o que a voz lê errado` | pass |
| C10 | `run unit / (pass) speech > usa a escuta completa quando cabe` | pass |
| C11 | `run voz / ✓ entende melhor que o Whisper Base` | pass |
| C12 | `run voz / ✓ transcreve em até 2 s` | pass |
| C13 | `run unit / (pass) live-voice-session > pede para repetir quando não entende` | pass |
| C14 | `! grep -rnE "OutputStream/FileWriter/RandomAccessFile/writeBytes/writeText/appendBytes" modules/ai-native/andr` | pass |
| C15 | `run unit / (pass) microphone > começa a transcrever em 300 ms de pausa` | pass |
| C16 | `run unit / (pass) microphone > descarta a transcrição quando a fala continua` | pass |
| C17 | `run unit / (pass) turn-detector > encerra em 700 ms quando a frase terminou` | pass |
| C18 | `run unit / (pass) turn-detector > espera 1.200 ms quando a frase não terminou` | pass |
| C19 | `run unit / (pass) microphone > aproveita a transcrição da pausa` | pass |
| C20 | `run unit / (pass) engine > lê a conversa antes da primeira fala` | pass |
| C21 | `run voz / ✓ turno por voz avalia só o que é novo` | pass |
| C22 | `run unit / (pass) speech-text > começa a falar no primeiro trecho` | pass |
| C23 | `run unit / (pass) use-live-voice > carrega a voz antes de ouvir` | pass |
| C24 | `run voz / ✓ começa a falar em até 5 s` | **fail** |
| C25 | `run unit / (pass) speech > exige 400 MB de folga` | pass |
| C26 | `run unit / (pass) speech > usa o Whisper quando a memória não basta` | pass |
| C27 | `run unit / (pass) voice-screens > explica o bloqueio por falta de memória` | pass |
| C28 | `run voz / ✓ fecha em até 2 s e devolve a memória` | pass |
| C29 | `run voz / ✓ usa até 2.300 MB com os três modelos` | **fail** |
| C30 | `run voz / ✓ não acumula memória em 20 turnos` | pass |
| C31 | `run unit / (pass) voice-screens > mostra o tamanho do download antes de começar` | pass |
| C32 | `run unit / (pass) voice-pack > confere o SHA-256 antes de usar` | pass |
| C33 | `run unit / (pass) voice-pack > apaga o arquivo com erro` | pass |
| C34 | `run unit / (pass) voice-pack > baixa só o que falta` | pass |
| C35 | `run unit / (pass) voice-pack > avisa quando falta espaço` | pass |
| C36 | `run unit / (pass) voice-pack > apaga todos os arquivos` | pass |
| C37 | `run unit / (pass) voice-screens > mostra os créditos e as regras de uso` | pass |
| C38 | `grep -q "sherpa-onnx-static-link-onnxruntime-2\." modules/ai-native/expo-module.config.json` | pass |
| C39 | `run unit / (pass) turn-detector > descarta o ventilador ligado em uma sala quieta` | pass |
| C40 | `run unit / (pass) turn-detector > encerra a fala com ruído ao fundo` | pass |
| C41 | `run voz / ✓ mede os três cenários em 3 rodadas` | pass |
| C42 | `run voz / ✓ registra memória e temperatura` | pass |
| C43 | `test -z "$(git ls-files / grep -iE "\.(wav/ogg)$")" && ! grep -rhE '"text": "[^(]' .specs/features/voice-loop/` | pass |
| C44 | `run unit / (pass) use-live-voice > para ao ir para segundo plano` | pass |
| C45 | `run unit / (pass) use-live-voice > pausa a conversa quando outro app toma o áudio` | pass |
| C46 | `run unit / (pass) use-live-voice > cancela a transcrição antes de liberar os modelos ao sair` | pass |
| C47 | `run unit / (pass) turn-detector > encerra em 28 s` | pass |
| C48 | `run unit / (pass) use-live-voice > espera a resposta do chat` | pass |
| C49 | `run unit / (pass) speech-text > não lê código, mesmo com várias linhas e ainda sendo escrito` | pass |
| C50 | `run unit / (pass) engine > a voz não substitui o cache do chat` | pass |
| C51 | `run unit / (pass) use-live-voice > fala e mostra a ajuda sem chamar o modelo` | pass |
| C52 | `run unit / (pass) TextEngine > deixa metade do contexto para uma resposta longa` | pass |
| C53 | `run unit / (pass) live-voice-session > avisa, escreve a história inteira e só então começa a ler` | pass |
| C54 | `run unit / (pass) useVoiceInput > grava, transcreve e entrega o texto` | pass |
| C55 | `run unit / (pass) useVoiceInput > volta ao início quando nada foi entendido` | pass |
| C56 | `grep -q "if (text_paused)" patches/llama.rn@0.13.0.patch && grep -q "TextPause.during { model.generateWithConf` | pass |
| C57 | `run unit / (pass) use-live-voice > continua a história mesmo depois de outro assunto` | pass |
| C58 | `run unit / (pass) use-live-voice > o app executa o pedido e fala o que fez, sem o modelo` | pass |
| C59 | `run unit / (pass) use-live-voice > fala quando a história não pôde ser guardada` | pass |
| Run voz | `bun run perf:check --voice` | **fail** - exit 1 |
| Build | `npx tsc --noEmit` | pass |

## Output

`Run unit` - exit 0

```
 shared/random-id.ts                                      |    0.00 |   75.00 | 
 shared/safety/health.ts                                  |  100.00 |  100.00 | 
 shared/safety/help.ts                                    |  100.00 |  100.00 | 
 shared/safety/index.ts                                   |  100.00 |   92.11 | 58-60
 shared/safety/normalize.ts                               |  100.00 |   97.50 | 50-51
 shared/safety/patterns.ts                                |  100.00 |  100.00 | 
 shared/utils/app-error.ts                                |   57.14 |   72.97 | 97-99,106-108,115-118
 tests/helpers/file-system.ts                             |   94.12 |   96.00 | 12-13
 tests/setup.ts                                           |  100.00 |  100.00 | 
----------------------------------------------------------|---------|---------|-------------------

 514 pass
 0 fail
 9429 expect() calls
Ran 514 tests across 72 files. [14.93s]
```

`Run voz` - exit 1

```
    conversa nova 2254 ms, turno seguinte 3402 ms, conversa longa 8566 ms
✗ usa até 2.300 MB com os três modelos
    2344 MB no pico
✓ não acumula memória em 20 turnos
    -19 MB do turno 5 ao 20
✓ para o som em até 300 ms
    47, 9, 33 ms
✓ fecha em até 2 s e devolve a memória
    78 ms, de 2291 para 1024 MB
✓ mede os três cenários em 3 rodadas
    3, 3, 3
✓ registra memória e temperatura
    32 °C a 33 °C
$ node scripts/perf/check.mjs --voice
error: script "perf:check" exited with code 1
```

`! grep -rn "expo-speech" app features shared package.json` - exit 0

```
(no output)
```

`! grep -rnE "OutputStream/FileWriter/RandomAccessFile/writeBytes/writeText/appendBytes" modules/ai-native/andr` - exit 0

```
(no output)
```

`grep -q "sherpa-onnx-static-link-onnxruntime-2\." modules/ai-native/expo-module.config.json` - exit 0

```
(no output)
```

`test -z "$(git ls-files / grep -iE "\.(wav/ogg)$")" && ! grep -rhE '"text": "[^(]' .specs/features/voice-loop/` - exit 0

```
(no output)
```

`grep -q "if (text_paused)" patches/llama.rn@0.13.0.patch && grep -q "TextPause.during { model.generateWithConf` - exit 0

```
(no output)
```
