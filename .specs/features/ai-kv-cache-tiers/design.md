# Cache KV em camadas Design

**Spec**: `.specs/features/ai-kv-cache-tiers/spec.md`
**Status**: Draft

---

## Architecture Overview

Abordagem A do `brainstorm.md`, aprovada com a spec. O llama.rn continua fazendo a inferência. A RAM guarda o cache da conversa atual e os arquivos guardam o das outras.

```mermaid
sequenceDiagram
    participant UI as Chat
    participant E as TextEngine
    participant W as context-window
    participant C as context-cache
    participant L as llama.rn
    UI->>E: generate(mensagens, conversationId)
    E->>W: cortar para caber no contexto
    alt outra conversa está na RAM
        E->>C: gravar a anterior
        E->>C: restaurar a nova
        C->>L: loadSession (ou clearCache se não houver)
    end
    E->>L: completion
    L->>L: avalia só o que difere do cache
    L-->>UI: tokens e cachedTokens
```

O llama.rn compara os tokens do pedido com os que estão na RAM e avalia só a diferença. Por isso, um cache que não serve custa tempo, mas não muda o texto do pedido.

---

## Code Reuse Analysis

| Component | Location | How to Use |
| --- | --- | --- |
| Fila de carga | `shared/ai/text-generation/engine.ts` | Manter |
| Recuperação de falta de memória | `shared/ai/text-generation/oom-recovery.ts` | Manter e limpar o cache junto |
| `ThinkTagParser`, ferramentas, consentimento | `shared/ai/text-generation`, `shared/ai/tools` | Sem mudança |
| `saveSession`, `loadSession`, `getFormattedChat`, `tokenize`, `loadLlamaModelInfo` | `llama.rn` 0.13.0 | Usar direto |
| `Result` e códigos de erro | `shared/utils/app-error.ts` | Vira o único tipo |

| System | Integration Method |
| --- | --- |
| Conversas (MMKV) | O id da conversa passa a chegar ao motor. As mensagens salvas não mudam |
| PR 181 (criptografia das conversas) | Independente. A chave do cache é própria e pode ser perdida sem perda de conversas |

---

## Components

### ai-native

- **Purpose**: Dar ao TypeScript o que só o Android sabe: memória disponível, frequência dos núcleos e criptografia de arquivos grandes.
- **Location**: `modules/ai-native/` (módulo local do Expo, em Kotlin)
- **Interfaces**:
  - `getAvailableMemory(): number | null` - `MemAvailable` de `/proc/meminfo`, em bytes
  - `getCpuMaxFrequencies(): number[]` - kHz por núcleo, vazio se não puder ler
  - `encryptFile(source, target, header): Promise<void>` - grava em temporário e renomeia
  - `decryptFile(source, target): Promise<string>` - devolve o cabeçalho
  - `readHeader(source): Promise<string>`
- **Dependencies**: Android Keystore e `javax.crypto`. Sem biblioteca nova.
- **Formato**: cabeçalho JSON em texto claro, sem conteúdo da conversa, e blocos de 1 MB em AES-256-GCM. Cada bloco autentica o cabeçalho, sua posição e se é o último. Uma chave aleatória cifra os dados, e o Keystore cifra essa chave, porque cifrar dezenas de MB dentro do Keystore é lento.

### device-plan

- **Purpose**: Decidir threads, reorganização, contexto e tipo do KV.
- **Location**: `shared/ai/text-generation/config.ts`
- **Interfaces**:
  - `pickThreads(frequencies: number[], cores: number): number`
  - `kvBytesPerToken(metadata, type): number`
  - `planLoad(input: LoadPlanInput): LoadPlan`
- **Reuses**: `validateContextConfig` e `InsufficientMemoryError`

### context-window

- **Purpose**: Escolher quais mensagens cabem, mantendo o ponto de corte estável.
- **Location**: `shared/ai/text-generation/context-window.ts`
- **Interfaces**:
  - `fitMessages(messages, countTokens, nCtx, previousCut): Promise<Fit>`

### context-cache

- **Purpose**: Gravar, validar, restaurar e apagar os caches em arquivo.
- **Location**: `shared/ai/context-cache/`
- **Interfaces**:
  - `save(context, key, tokenCount): Promise<void>` - nunca lança
  - `restore(context, key, nCtx): Promise<number>` - tokens restaurados, 0 se não houver
  - `removeConversation(id)`, `removeModel(id)`, `clearTemporary()`
- **Dependencies**: `ai-native`, `expo-file-system`

### TextEngine

- **Purpose**: Ordenar carga, troca de conversa e geração. Um pedido por vez.
- **Location**: `shared/ai/text-generation/engine.ts`
- **Interfaces**:
  - `generate(messages, options: { conversationId, ... })`
  - `persistCache(): Promise<void>`
  - `forgetConversation(id): Promise<void>`

### perf

- **Purpose**: Medir no aparelho com conversas fictícias.
- **Location**: `scripts/perf/` e `app/perf.tsx`, rota que só existe na versão de teste

---

## Data Models

```typescript
/** Cabeçalho em texto claro do arquivo de cache. */
interface CacheHeader {
  format: 1
  modelId: string
  modelBytes: number
  cacheTypeK: string
  cacheTypeV: string
  engineVersion: string
  tokenCount: number
}

interface LoadPlan {
  n_ctx: number
  n_threads: number
  no_extra_bufts: boolean
  cache_type: "q8_0" | "q4_0"
}

interface Fit {
  messages: Message[]
  /** Quantidade de mensagens retiradas do início; 0 quando tudo cabe. */
  cut: number
}
```

O nome do arquivo é o SHA-256 do id da conversa com o id do modelo, em `cache/kv/<modelo>/`. A data de modificação é a de último uso.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Arquivo ausente, de outra versão ou corrompido | Apagar, limpar a RAM e reler | Resposta mais lenta uma vez |
| Falha ao gravar | Log | Nenhum |
| Chave perdida no Keystore | Criar outra e apagar os caches antigos | Resposta mais lenta uma vez |
| Mensagem maior que o contexto | `MESSAGE_TOO_LONG` | Texto de KVT-25 |
| Pedido durante outro | `BUSY` | Nenhum: o botão já fica bloqueado |
| Falta de memória | Limpar o cache e recarregar com metade do contexto | O comportamento de hoje |

---

## Risks & Concerns

| Concern | Location | Impact | Mitigation |
| --- | --- | --- | --- |
| Token não avaliado no cache após cancelar | llama.rn 0.12, `rn-completion.cpp` | Erro no turno seguinte | Atualizar para 0.13.0, que o descarta em `endCompletion` |
| `saveSession` guarda o estado inteiro do contexto | `JSISession.h` | Arquivo cresce com a conversa: 59,5 MB a 1.024 tokens | Limite de 512 MB e gravação só com 256 tokens novos |
| Cópia temporária sem criptografia | `context-cache` | Texto legível por instantes na pasta privada | Apagar ao fim da carga e ao iniciar o app |
| O Android pode encerrar o app durante a gravação em segundo plano | `useCachePersistence.ts` | Arquivo incompleto | Temporário e renomeação |
| Reorganizar os pesos usa cerca de 250 MB que o sistema não pode liberar sozinho | `config.ts` | Mais risco de encerramento em segundo plano | Só ligar com folga (KVT-11) |
| Três testes já falham no PR 182 | `whisper-*`, `realtime.property` | O gate geral começa vermelho | O gate compara com essa lista fixa |
| `expo lint` já tem 1 erro | `components/ui/input.tsx` | Idem | Lint só nos arquivos alterados |
| iOS não tem o módulo nativo | `modules/ai-native` | Sem memória real nem cache em arquivo | O módulo devolve vazio, e o motor usa os valores de KVT-10 e KVT-17 e só a RAM |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Comparar prefixos | Deixar com o llama.rn | Ele compara tokens; refazer em TypeScript duplicaria a regra |
| Rust | Não usar | O tempo está no motor em C++ |
| Kotlin para criptografia | `javax.crypto` | Usa as instruções AES do processador, sem ponte nova |
| Expo | Manter | Ver Assumptions na spec |
