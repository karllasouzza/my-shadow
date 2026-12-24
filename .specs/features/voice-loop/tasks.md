# Conversa por voz local Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/voice-loop/design.md`
**Status**: Draft
**Build**: `npx tsc --noEmit`
**Run unit**: `env -u CLAUDECODE bun test --isolate tests/unit/shared/ai tests/unit/features tests/unit/perf`
**Run voz**: `bun run perf:check --voice`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `docs/TESTING.md`, `bunfig.toml`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Turnos, frases, números e sessão de voz | unit | Todos os ramos; um teste por critério | `tests/unit/features/voice/**` | `bun test --isolate tests/unit/features/voice` |
| Pacote de voz, escolha por memória e motor | unit | Um teste por critério | `tests/unit/shared/ai/**` | `bun test --isolate tests/unit/shared/ai` |
| Escuta e fala nativas | medição no aparelho | Ciclo completo com as gravações | `scripts/perf/` | `bun run perf:android --voice` |
| Telas | unit | Textos e gestos | `tests/unit/features/**` | `bun test --isolate tests/unit/features` |

## Gate Check Commands

> Generated from codebase - confirm before Execute. A branch começa com 1 teste falhando (`realtime.property`). Nenhum outro pode falhar.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | Tarefas com testes em TypeScript | `bun test --isolate tests/unit/shared/ai tests/unit/features` |
| Full | Tarefas com medição | Quick, mais `bun run perf:check --voice` |
| Build | Fim de fase e tarefas sem teste | `npx tsc --noEmit`, `npx eslint` nos arquivos alterados e `bun run test` |

---

## Execution Plan

### Phase 1: Escuta e fala no app

```
T1 → T2 → T3 → T4
```

### Phase 2: Turnos sem espera

```
T4 → T5 → T6 → T7 → T8 → T9
```

### Phase 3: Memória e telas

```
T9 → T10 → T11
```

### Phase 4: Medição no aparelho

```
T11 → T12
T11 → T13 → T14
```

---

## Task Breakdown

### T1: Medir os três modelos abertos juntos

**What**: Medir os três modelos abertos juntos.
**Where**: `.specs/features/voice-loop/evidence/three-models.txt`
**Depends on**: None
**Reuses**: `ciclo` e o app de teste
**Requirement**: VOZ-25, VOZ-29

**Done when**:

- [x] Memória livre, PSS e tempo de carga com texto, escuta e fala abertos
- [x] Fala gerada enquanto o texto é escrito, com 1 e 2 threads
- [x] Se não couber, a escuta mais leve ou um modelo de cada vez entra no design antes de T2
- [x] Gate `build` passa sem falhas novas

**Tests**: none
**Gate**: build

**Commit**: `docs(voz): memória dos três modelos juntos`

---

### T2: Rodar a escuta e a fala no módulo nativo

**What**: Rodar a escuta e a fala no módulo nativo.
**Where**: `modules/ai-native/android/src/main/java/expo/modules/ainative/SpeechEngine.kt`
**Depends on**: T1
**Reuses**: módulo `ai-native`
**Requirement**: VOZ-01, VOZ-14, VOZ-38

**Done when**:

- [ ] O app de teste compila com o sherpa-onnx 2.0.4 e fala uma frase no celular
- [ ] Nenhum áudio é gravado em arquivo
- [ ] Um clone novo baixa a biblioteca com SHA-256 conferido
- [ ] Gate `build` passa sem falhas novas

**Tests**: none
**Gate**: build

**Commit**: `feat(voz): escuta e fala locais no Android`

---

### T3: Baixar, conferir e apagar o pacote de voz

**What**: Baixar, conferir e apagar o pacote de voz.
**Where**: `shared/ai/models/voice-pack.ts`
**Depends on**: T2
**Reuses**: `shared/ai/models/downloads.ts`
**Requirement**: VOZ-31, VOZ-32, VOZ-33, VOZ-34, VOZ-35, VOZ-36

**Done when**:

- [x] Um download só para os arquivos de escuta e fala, com SHA-256
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): pacote único de escuta e fala`

---

### T4: Oferecer escuta e fala por uma interface única

**What**: Oferecer escuta e fala por uma interface única.
**Where**: `shared/ai/speech/runtime.ts`
**Depends on**: T3
**Reuses**: `Result` e `getAvailableMemory`
**Requirement**: VOZ-07, VOZ-10, VOZ-25, VOZ-26, VOZ-27, VOZ-28

**Done when**:

- [x] A escolha entre o Parakeet e o Whisper sai da memória livre
- [x] A voz escolhida é guardada
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): escolhe a escuta pela memória livre`

---

### T5: Encerrar o turno pelo texto e pelo silêncio

**What**: Encerrar o turno pelo texto e pelo silêncio.
**Where**: `features/voice/model/turn-detector.ts`
**Depends on**: T4
**Reuses**: `TurnDetector`
**Requirement**: VOZ-17, VOZ-18, VOZ-39, VOZ-40, VOZ-47

**Done when**:

- [x] Limites de 700 e 1.200 ms testados dos dois lados
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): encerra a fala mais cedo quando a frase terminou`

---

### T6: Transcrever durante a pausa

**What**: Transcrever durante a pausa.
**Where**: `features/voice/service/microphone.ts`
**Depends on**: T5
**Reuses**: `listenForTurn`
**Requirement**: VOZ-13, VOZ-15, VOZ-16, VOZ-19

**Done when**:

- [x] Uma transcrição por vez; a de uma fala que continuou é descartada
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `perf(voz): transcreve enquanto espera o fim da fala`

---

### T7: Preparar o texto para ser falado

**What**: Preparar o texto para ser falado.
**Where**: `features/voice/model/spoken-numbers.ts`
**Depends on**: T6
**Reuses**: `toSpeakable`
**Requirement**: VOZ-09, VOZ-22, VOZ-49, VOZ-52

**Done when**:

- [x] Horas, datas, porcentagens, reais e números por extenso
- [x] A primeira frase pode terminar em vírgula
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): lê números por extenso e começa a falar antes`

---

### T8: Gerar a próxima frase enquanto a atual toca

**What**: Gerar a próxima frase enquanto a atual toca.
**Where**: `features/voice/service/speaker.ts`
**Depends on**: T7
**Reuses**: contrato `Speaker`
**Requirement**: VOZ-02, VOZ-03, VOZ-04, VOZ-05, VOZ-06, VOZ-45

**Done when**:

- [x] O `expo-speech` sai do app e das medições
- [x] Só uma frase gerada adiante
- [x] Interromper para o som e descarta a fila
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `perf(voz): gera a próxima frase durante a atual`

---

### T9: Ler a conversa ao abrir a tela de voz

**What**: Ler a conversa ao abrir a tela de voz.
**Where**: `shared/ai/text-generation/engine.ts`
**Depends on**: T8
**Reuses**: preparação entre mensagens
**Requirement**: VOZ-20, VOZ-21, VOZ-48, VOZ-50

**Done when**:

- [x] Apagar a conversa apaga o cache do chat e o da voz
- [x] O primeiro turno encontra a conversa lida
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `perf(voz): prepara a conversa ao abrir a tela`

---

### T10: Ligar as peças na sessão de voz

**What**: Ligar as peças na sessão de voz.
**Where**: `features/voice/view-model/use-live-voice.ts`
**Depends on**: T9
**Reuses**: `LiveVoiceSession`
**Requirement**: VOZ-23, VOZ-44, VOZ-46, VOZ-51

**Done when**:

- [x] Sair da tela cancela o trabalho e só depois libera os modelos
- [x] A verificação de risco compartilhada roda sobre a transcrição, antes do modelo; a voz não fica pronta sem ela
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): conversa inteira com escuta e fala locais`

---

### T11: Escolher a voz, ouvir amostra e ver créditos

**What**: Escolher a voz, ouvir amostra e ver créditos.
**Where**: `features/voice/view/voice-settings.tsx`
**Depends on**: T10
**Reuses**: componentes de `controle`
**Requirement**: VOZ-08, VOZ-37

**Done when**:

- [x] Troca entre a voz feminina e a masculina, com amostra
- [x] Créditos e licenças do Parakeet e do Supertonic
- [x] Gate `quick` passa sem falhas novas

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): escolha da voz e créditos`

---

### T12: Medir o ciclo completo no aparelho

**What**: Medir o ciclo completo no aparelho.
**Where**: `scripts/perf/android.mjs`
**Depends on**: T11
**Reuses**: `perf:android --voice`
**Requirement**: VOZ-11, VOZ-12, VOZ-24, VOZ-29, VOZ-30, VOZ-41, VOZ-42, VOZ-43

**Done when**:

- [ ] 3 rodadas dos três cenários e 20 turnos seguidos
- [ ] Relatório em `evidence/` sem as gravações
- [ ] Gate `full` passa sem falhas novas

**Tests**: unit
**Gate**: full

**Commit**: `perf(voz): mede o ciclo completo no aparelho`

---

### T13: Mostrar o texto ao vivo e testar a escuta mais leve

**What**: Mostrar o texto enquanto a pessoa fala e permitir uma escuta em teste.
**Where**: `features/voice/service/microphone.ts`
**Depends on**: T11
**Reuses**: `transcribeTurn`, `VOICE_PACK_FILES`
**Requirement**: VOZ-60, VOZ-61, VOZ-62, VOZ-63, VOZ-64

**Done when**:

- [x] O texto aparece durante a fala na conversa e no ditado
- [x] A escuta em teste entra e sai pelo cabo, sem mexer no pacote da loja
- [x] Gate `quick` passa

**Tests**: unit
**Gate**: quick

**Commit**: `feat(voz): texto ao vivo e escuta mais leve em teste`

---

### T14: Falar enquanto escreve, com legenda de duas linhas

**What**: Falar em trechos curtos e mostrar só o que está sendo dito.
**Where**: `features/voice/model/captions.ts`
**Depends on**: T13
**Reuses**: `SentenceReader`, `createSpeaker`
**Requirement**: VOZ-22, VOZ-53, VOZ-65, VOZ-66, VOZ-67

**Done when**:

- [x] Histórias e textos começam a ser falados antes de terminar
- [x] A tela mostra duas linhas, com a que está sendo dita em cima
- [x] As pausas entre os trechos foram medidas no aparelho (`evidence/voice-pieces.json`: numa história, só 2 das 16 passam de 0,25 s, a maior com 1,2 s, no começo; parar o som leva até 73 ms)

**Tests**: unit
**Gate**: full

**Commit**: `feat(voz): fala enquanto escreve, com legenda de duas linhas`

---

## Checks

**C1** - A fala sai do Supertonic no app, sem o motor do Android (VOZ-01)
Proof: `! grep -rn "expo-speech" app features shared package.json`

**C2** - A primeira frase começa a ser gerada antes do fim da resposta (VOZ-02)
Proof: run unit | (pass) live-voice-session > fala a primeira frase com a resposta ainda sendo escrita

**C3** - Durante uma frase, a seguinte já é gerada (VOZ-03)
Proof: run unit | (pass) speaker > gera a próxima frase enquanto a atual toca

**C4** - As frases tocam na ordem escrita (VOZ-04)
Proof: run unit | (pass) speaker > mantém a ordem quando a segunda fica pronta antes

**C5** - Interromper para o som em até 300 ms e descarta a fila (VOZ-05)
Proof: run voz | ✓ para o som em até 300 ms

**C6** - Uma falha na fala pausa a conversa com o aviso (VOZ-06)
Proof: run unit | (pass) live-voice-session > pausa e avisa quando não consegue falar

**C7** - A voz escolhida vale na próxima frase e fica guardada (VOZ-07)
Proof: run unit | (pass) speech > usa e guarda a voz escolhida

**C8** - Tocar para ouvir fala uma frase curta com aquela voz (VOZ-08)
Proof: run unit | (pass) voice-sample > toca uma frase curta com a voz tocada

**C9** - Horas, datas, porcentagens, reais e números de 0 a 9.999 por extenso (VOZ-09)
Proof: run unit | (pass) spoken-numbers > escreve por extenso o que a voz lê errado

**C10** - Com o pacote e memória, a escuta é a completa (VOZ-10)
Proof: run unit | (pass) speech > usa a escuta completa quando cabe

**C11** - Nas três gravações há menos palavras erradas que no Whisper Base (VOZ-11)
Proof: run voz | ✓ entende melhor que o Whisper Base

**C12** - Falas de até 12 s são transcritas em até 2 s (VOZ-12)
Proof: run voz | ✓ transcreve em até 2 s

**C13** - Transcrição vazia mostra o aviso e volta a ouvir (VOZ-13)
Proof: run unit | (pass) live-voice-session > pede para repetir quando não entende

**C14** - O nativo não grava áudio em arquivo (VOZ-14)
Proof: `! grep -rnE "OutputStream|FileWriter|RandomAccessFile|writeBytes|writeText|appendBytes" modules/ai-native/android/src/main --include=*.kt --exclude=FileVault.kt`

**C15** - Uma pausa de 300 ms começa a transcrição com o microfone aberto (VOZ-15)
Proof: run unit | (pass) microphone > começa a transcrever em 300 ms de pausa

**C16** - Voltar a falar descarta a transcrição e continua o turno (VOZ-16)
Proof: run unit | (pass) microphone > descarta a transcrição quando a fala continua

**C17** - Frase terminada encerra com 700 ms (VOZ-17)
Proof: run unit | (pass) turn-detector > encerra em 700 ms quando a frase terminou

**C18** - Sem esse final, encerra só com 1.200 ms (VOZ-18)
Proof: run unit | (pass) turn-detector > espera 1.200 ms quando a frase não terminou

**C19** - O turno usa a transcrição já pronta (VOZ-19)
Proof: run unit | (pass) microphone > aproveita a transcrição da pausa

**C20** - Abrir a tela começa a leitura da conversa (VOZ-20)
Proof: run unit | (pass) engine > lê a conversa antes da primeira fala

**C21** - Depois da leitura, avalia só o que é novo mais 64 tokens (VOZ-21)
Proof: run voz | ✓ turno por voz avalia só o que é novo

**C22** - A fala vai em trechos curtos que crescem (VOZ-22)
Proof: run unit | (pass) speech-text > fala em trechos curtos que vão crescendo

**C23** - A voz é carregada antes de mostrar que ouve (VOZ-23)
Proof: run unit | (pass) use-live-voice > carrega a voz antes de ouvir

**C24** - Mediana de até 5 s até o primeiro som nos três cenários (VOZ-24)
Proof: run voz | ✓ começa a falar em até 5 s

**C25** - O Parakeet só carrega com a memória dele, a da fala e mais 400 MB (VOZ-25)
Proof: run unit | (pass) speech > exige 400 MB de folga

**C26** - Sem memória e com Whisper, usa o Whisper e avisa (VOZ-26)
Proof: run unit | (pass) speech > usa o Whisper quando a memória não basta

**C27** - Sem memória e sem Whisper, mostra o bloqueio (VOZ-27)
Proof: run unit | (pass) voice-screens > explica o bloqueio por falta de memória

**C28** - Fechar a tela libera escuta e fala em até 2 s (VOZ-28)
Proof: run voz | ✓ fecha em até 2 s e devolve a memória

**C29** - PSS de até 2.300 MB com os três modelos (VOZ-29)
Proof: run voz | ✓ usa até 2.300 MB com os três modelos

**C30** - Entre o turno 5 e o 20, a memória cresce no máximo 50 MB (VOZ-30)
Proof: run voz | ✓ não acumula memória em 20 turnos

**C31** - Um único download mostra o tamanho total antes (VOZ-31)
Proof: run unit | (pass) voice-screens > mostra o tamanho do download antes de começar

**C32** - O arquivo só é usado depois do SHA-256 (VOZ-32)
Proof: run unit | (pass) voice-pack > confere o SHA-256 antes de usar

**C33** - SHA-256 errado apaga o arquivo e devolve o aviso (VOZ-33)
Proof: run unit | (pass) voice-pack > apaga o arquivo com erro

**C34** - Tentar de novo baixa só o que falta (VOZ-34)
Proof: run unit | (pass) voice-pack > baixa só o que falta

**C35** - Sem espaço para o pacote mais 1 GB, avisa quanto falta (VOZ-35)
Proof: run unit | (pass) voice-pack > avisa quando falta espaço

**C36** - Apagar a voz apaga todos os arquivos (VOZ-36)
Proof: run unit | (pass) voice-pack > apaga todos os arquivos

**C37** - Os créditos e as regras de uso aparecem no app (VOZ-37)
Proof: run unit | (pass) voice-screens > mostra os créditos e as regras de uso

**C38** - A biblioteca é o sherpa-onnx 2, sem espeak-ng (VOZ-38)
Proof: `grep -q "sherpa-onnx-static-link-onnxruntime-2\." modules/ai-native/expo-module.config.json`

**C39** - 10 s de ruído constante não abrem um turno (VOZ-39)
Proof: run unit | (pass) turn-detector > descarta o ventilador ligado em uma sala quieta

**C40** - Com ruído, encerra em até 1.500 ms depois da última palavra (VOZ-40)
Proof: run unit | (pass) turn-detector > encerra a fala com ruído ao fundo

**C41** - O comando mede etapas e total em 3 rodadas (VOZ-41)
Proof: run voz | ✓ mede os três cenários em 3 rodadas

**C42** - O relatório traz memória e temperatura (VOZ-42)
Proof: run voz | ✓ registra memória e temperatura

**C43** - Nem as gravações nem o que foi dito nelas estão no repositório (VOZ-43)
Proof: `test -z "$(git ls-files | grep -iE "\.(wav|ogg)$")" && ! grep -rhE '"text": "[^(]' .specs/features/voice-loop/evidence`

**C44** - Ir para segundo plano para o som e fecha o microfone (VOZ-44)
Proof: run unit | (pass) use-live-voice > para ao ir para segundo plano

**C45** - Perder o áudio para outro app para a fala e pausa (VOZ-45)
Proof: run unit | (pass) use-live-voice > pausa a conversa quando outro app toma o áudio

**C46** - Sair da tela cancela antes de liberar (VOZ-46)
Proof: run unit | (pass) use-live-voice > cancela a transcrição antes de liberar os modelos ao sair

**C47** - Com 28 s, o turno se encerra (VOZ-47)
Proof: run unit | (pass) turn-detector > encerra em 28 s

**C48** - A voz espera a resposta do chat terminar (VOZ-48)
Proof: run unit | (pass) use-live-voice > espera a resposta do chat

**C49** - Trecho só com símbolos é pulado (VOZ-49)
Proof: run unit | (pass) speech-text > não lê código, mesmo com várias linhas e ainda sendo escrito

**C50** - Falar numa conversa não apaga o cache do chat dela (VOZ-50)
Proof: run unit | (pass) engine > a voz não substitui o cache do chat

**C51** - Fala com risco de vida recebe ajuda falada e escrita, sem passar pelo modelo (VOZ-51)
Proof: run unit | (pass) use-live-voice > fala e mostra a ajuda sem chamar o modelo

**C52** - A história é gerada sem limite próprio e com metade do contexto livre (VOZ-52)
Proof: run unit | (pass) TextEngine > deixa metade do contexto para uma resposta longa

**C53** - A história é falada enquanto é escrita (VOZ-53)
Proof: run unit | (pass) speech-text > começa com cinco palavras, antes de a frase terminar

**C54** - O ditado do chat entrega o texto para revisar (VOZ-54)
Proof: run unit | (pass) useVoiceInput > grava, transcreve e entrega o texto

**C55** - Ditado sem texto explica e volta ao início (VOZ-55)
Proof: run unit | (pass) useVoiceInput > volta ao início quando nada foi entendido

**C56** - O texto espera enquanto a frase vira som (VOZ-56)
Proof: `grep -q "if (text_paused)" patches/llama.rn@0.13.0.patch && grep -q "TextPause.during { model.generateWithConfig" modules/ai-native/android/src/main/java/expo/modules/ainative/SpeechEngine.kt`
**C57** - A história fica guardada, e a continuação vai para o mesmo documento (VOZ-57)
Proof: run unit | (pass) use-live-voice > continua a história mesmo depois de outro assunto


**C58** - O app executa o pedido sobre documentos e fala o que fez (VOZ-58)
Proof: run unit | (pass) use-live-voice > o app executa o pedido e fala o que fez, sem o modelo

**C59** - Uma história que não coube é avisada em voz alta (VOZ-59)
Proof: run unit | (pass) use-live-voice > fala quando a história não pôde ser guardada

**C60** - O texto aparece durante a fala, e a resposta usa a fala inteira (VOZ-60)
Proof: run unit | (pass) microphone > mostra o que entendeu enquanto a pessoa ainda fala

**C61** - O ditado mostra o texto e entrega o da fala inteira (VOZ-61)
Proof: run unit | (pass) dictation > mostra o texto enquanto a pessoa fala, e entrega o da fala inteira

**C62** - Com o Whisper, o texto só aparece no fim (VOZ-62)
Proof: run unit | (pass) dictation > não mostra ao vivo com o Whisper, que é lento

**C63** - A escuta leve é um download à parte e escuta no lugar da maior (VOZ-63)
Proof: run unit | (pass) voice-pack > a escuta leve é baixada à parte e escuta no lugar da maior

**C64** - Com a escuta leve, o app espera o silêncio inteiro (VOZ-64)
Proof: run unit | (pass) microphone > espera o silêncio inteiro quando o ponto final não é confiável

**C65** - A tela mostra a linha que está sendo dita e a próxima (VOZ-65)
Proof: run unit | (pass) live-voice-session > mostra só a linha que está sendo dita e a próxima

**C66** - A ajuda e a resposta sem som aparecem inteiras (VOZ-66)
Proof: run unit | (pass) voice-screens > mostra inteira a ajuda e a resposta sem som

**C67** - Só fica a pausa que o texto pede (VOZ-67)
Proof: `grep -q "keepsOnlyThePauseThatTheTextAsksFor" modules/ai-native/android/src/test/java/expo/modules/ainative/SpeechEdgesTest.kt`

---

## Handoff

**Dispatched:** nada em andamento; o Verifier já respondeu em `verification.md`
**Medido no celular em 24/12/2026:** `evidence/voice-after.json`. Duas metas não batidas, à espera da Karlla: VOZ-24 na conversa longa (8,6 s; a meta é 5 s) e VOZ-29 (pico de 2.344 MB; uma medição igual, minutos antes, deu 2.297 MB; a meta é 2.300 MB).
**Medido com a escuta em teste e o Tucano 2:** `evidence/voice-light-tucano.json`. Pico de 1.497 MB (meta 2.300), primeiro som em 3,4 s, 3,1 s e 5,7 s (meta 5 s), 5 palavras erradas contra 8 do Parakeet. O texto ao vivo aparece de 0,4 a 1 s depois do início da fala. Falta testar o texto ao vivo com o microfone de verdade.
**Falta ouvir:** a Karlla testar com a própria voz (conversa, ditado e pedidos de documentos) e confirmar o texto da gravação 2, usado na contagem do C11.
**Settled mid-build:** "sim teremos a parte paga" (Karlla, 24/12/2026): só entram modelos e bibliotecas com uso comercial permitido, então a escuta é o Parakeet Mudou no mesmo dia: a escuta leve da NVIDIA (CC BY-NC 4.0) é um download à parte, porque a Karlla informou que a empresa compradora tem autorização da NVIDIA.
