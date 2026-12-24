# Conversa por voz local e rápida Design

**Spec**: `.specs/features/voice-loop/spec.md`
**Status**: Draft

---

## Architecture Overview

A escuta e a fala rodam no processo do app com o sherpa-onnx 2, dentro do módulo nativo `ai-native`. O TypeScript decide quando ouvir, transcrever, responder e falar. O nativo só transcreve um trecho de áudio e transforma uma frase em som.

```mermaid
sequenceDiagram
    participant P as Pessoa
    participant M as Microfone
    participant D as TurnDetector
    participant E as Escuta
    participant T as Motor de texto
    participant F as Fala
    Note over T,F: Ao abrir a tela: carrega escuta e fala, lê a conversa
    P->>M: fala
    M->>D: volume a cada 100 ms
    D->>E: pausa de 300 ms, transcreve o que já ouviu
    alt a pessoa volta a falar
        D->>E: descarta a transcrição
    else silêncio de 700 ms ou 1.200 ms
        D->>T: texto já pronto
        T->>F: primeira frase, com a resposta ainda sendo escrita
        F->>P: som da frase 1, enquanto gera a frase 2
    end
```

### Abordagens consideradas

| Abordagem | A favor | Contra |
| --- | --- | --- |
| **sherpa-onnx 2 no módulo `ai-native`** (escolhida) | Uma biblioteca Apache 2.0 para escuta e fala, a mesma já medida no celular. Trocar de modelo muda só o catálogo | O app cresce cerca de 25 a 40 MB |
| `react-native-sherpa-onnx` 0.4.4 | Menos código nativo nosso | Traz FFmpeg (LGPL) e usa o sherpa-onnx 1.x, que tem o espeak-ng (GPL) |
| ONNX Runtime direto, com o código do Supertonic | Biblioteca menor | Teríamos de escrever a decodificação da escuta e o preparo do texto |

---

## Code Reuse Analysis

| Component | Location | How to Use |
| --- | --- | --- |
| `LiveVoiceSession` | `features/voice/model/live-voice-session.ts` | Mantém os estados e a fila de frases. `listen` passa a devolver também o texto |
| `TurnDetector` | `features/voice/model/turn-detector.ts` | Ganha o evento de pausa e a espera variável |
| `SentenceReader` | `features/voice/model/speech-text.ts` | Ganha o primeiro trecho curto |
| `prepareSpeaker` | `features/voice/service/speaker.ts` | Mesmo contrato `{ speak, stop }`, com a voz do app |
| `getAvailableMemory` | `modules/ai-native` | Decide entre a escuta completa e o Whisper |
| `history` e preparação | `shared/ai/text-generation/engine.ts` | A preparação passa a poder ser pedida ao abrir a tela |
| Downloads | `shared/ai/models/downloads.ts` | O download de um arquivo vira a base do pacote de voz |
| `perf:android --voice` | `scripts/perf`, `features/perf` | Passa a medir o ciclo completo |

---

## Components

### SpeechEngine (nativo)
- **Purpose**: Transcrever e falar com o sherpa-onnx.
- **Location**: `modules/ai-native/android/src/main/java/expo/modules/ainative/SpeechEngine.kt`
- **Interfaces**:
  - `loadListening(dir, threads)` e `loadSpeaking(dir, threads)`
  - `transcribe(pcm: Uint8Array): string`
  - `synthesize(text, voice): id` gera a frase e guarda o som na memória
  - `play(id)` termina quando o som acaba; `onSpeechStart` avisa o primeiro som
  - `stopSpeaking()` e `releaseSpeech()`
- **Dependencies**: sherpa-onnx 2.0.4, `AudioTrack`, `AudioManager` para o foco de áudio.
- **Notas**: Uma fila de trabalho para a escuta e outra para a fala. `releaseSpeech` espera o trabalho em andamento antes de liberar a memória, para não fechar um modelo em uso.

### Módulo de voz
- **Purpose**: Dar ao app uma interface única de escuta e fala, com `Result`.
- **Location**: `shared/ai/speech/` (`index.ts`, `runtime.ts`, `voices.ts`)
- **Interfaces**: `loadSpeech(): Result<{ listening: "full" | "light" }>`, `transcribe`, `createSpeaker(voice)`, `releaseSpeech`, `getVoice`, `setVoice`
- **Reuses**: `shared/ai/stt` quando a memória não basta.

### Pacote de voz
- **Purpose**: Baixar, conferir e apagar os arquivos de escuta e fala como um item só.
- **Location**: `shared/ai/models/voice-pack.ts`
- **Interfaces**: `getVoicePack()`, `downloadVoicePack(onProgress)`, `removeVoicePack()`
- **Notas**: Cada arquivo tem endereço com a revisão fixa, tamanho e SHA-256 no código. O download vai para `.partial` e só ganha o nome final depois da conferência.

### Fim de fala
- **Purpose**: Decidir quando a pessoa terminou.
- **Location**: `features/voice/model/turn-detector.ts` e `features/voice/model/turn-end.ts`
- **Interfaces**: eventos `speech-start`, `pause`, `resume`, `speech-end`; `soundsFinished(text): boolean`

### Texto para falar
- **Purpose**: Escrever por extenso o que a voz lê errado.
- **Location**: `features/voice/model/spoken-numbers.ts`

---

## Data Models

```typescript
interface VoiceFile {
  path: string; // "listening/encoder.int8.onnx"
  url: string; // com a revisão fixa
  sizeBytes: number;
  sha256: string;
}

interface ListeningModel {
  id: string;
  files: readonly VoiceFile[];
  /** Medida no aparelho, com folga. */
  ramBytes: number;
  credit: string;
}
```

A voz escolhida (`"feminina"` ou `"masculina"`) fica nas preferências que o app já guarda.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Memória insuficiente ao abrir | Whisper, se houver; senão, bloqueio da tela | Textos de VOZ-26 e VOZ-27 |
| Arquivo com SHA-256 diferente | Apaga e devolve erro | "O download veio com erro. Tente de novo." |
| Falha ao gerar ou tocar | `speak` rejeita e a conversa pausa | "Não consegui falar em voz alta. O texto ficou na tela." |
| Transcrição antecipada falha | Transcreve de novo no fim do turno | Nenhum, só demora mais |
| Perda do foco de áudio | Para o som e pausa | A tela mostra a pausa |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Três modelos na memória | `features/voice/service/voice-models.ts` | O Android pode fechar o app | Medir os três juntos antes da primeira tarefa. Se não couber, modelo mais leve ou um de cada vez |
| Fala e texto disputam os 2 núcleos rápidos | `modules/ai-native` | Juntos, a fala demora de 2 a 4 vezes mais e perde para o próprio som | A fala roda com prioridade de áudio, e o texto cede os núcleos enquanto uma frase é gerada. A confirmar no aparelho |
| Transcrever em toda pausa gasta bateria | `features/voice/service/microphone.ts` | Mais calor em falas longas | Uma transcrição por vez; a pausa seguinte só começa outra depois |
| A tela de voz é do redesign | `features/voice/view` | Conflito com o PR 184 | Aqui só textos e a escolha da voz; combinar antes de mudar `VoiceState` |
| Sem testes no nativo da fala | `modules/ai-native/android/src/test` | Erro só aparece no celular | Lógica no TypeScript, com testes; o nativo passa pela medição no aparelho |
| Um modelo de texto maior passa do limite de memória | `shared/ai/text-generation/config.ts` | Os três somam 2.254 MB de 2.300 | Medir de novo se o modelo do app mudar, com contexto menor durante a voz |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Escuta | Parakeet TDT 0.6B v3 int8 | O FastConformer em português é mais leve e errou menos, mas a licença proíbe uso comercial, e o app terá uma parte paga |
| Biblioteca | sherpa-onnx 2.0.4 | É a versão medida no aparelho e não tem código GPL |
| Som | `AudioTrack` no nativo, com a frase inteira pronta | Gravar arquivos deixaria a fala no armazenamento e atrasaria o início |
| Preparação do pedido | Ler as instruções e a conversa ao abrir a tela | Hoje o primeiro turno de uma conversa longa espera cerca de 13 s só de leitura |
| Passos da fala | 5 | Conferido por transcrição: com 3 a primeira palavra se perdeu |
| Fim de fala pelo texto | Pontuação e última palavra | Não exige mais um modelo na memória. O Parakeet põe ponto também em alguns trechos cortados, mas marcou com reticências a pausa de 800 ms no meio de uma das gravações. Por isso reticências contam como frase aberta |
| Cache da voz | Chave própria, separada da do chat | As instruções são outras. Com a mesma chave, falar apagaria o que o chat já leu. Apagar a conversa ou uma lembrança apaga as duas |
| Entrega da biblioteca | AAR de 42 MB baixado por um script, com SHA-256 conferido, e ligado por `gradleAarProjects` do Expo | A versão 2 não está no Maven nem no JitPack, e o arquivo é grande para o repositório |
