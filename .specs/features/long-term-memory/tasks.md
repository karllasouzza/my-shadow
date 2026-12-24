# Memória de longo prazo Tasks

**Spec**: `.specs/features/long-term-memory/spec.md`
**Testes**: `env -u CLAUDECODE bun test --isolate tests/unit/shared/memory`
**Tipos**: `npx tsc --noEmit`

| Tarefa | Critérios | Onde | Estado |
| --- | --- | --- | --- |
| T1: armazenamento criptografado próprio | MEM-27, MEM-28, MEM-48, MEM-49 | `database/memory`, `database/vault.ts` | Feita |
| T2: guardar, corrigir, apagar, desligar | MEM-02 a MEM-05, MEM-20, MEM-21, MEM-23 a MEM-25, MEM-46 | `shared/memory/store.ts` | Feita |
| T3: busca por palavras | MEM-06, MEM-07, MEM-09, MEM-10 | `shared/memory/search.ts` | Feita. MEM-15 falta medir no celular |
| T4: lembranças no pedido do chat | MEM-08, MEM-11 a MEM-14, MEM-16, MEM-47 | `shared/memory/recall.ts`, `use-chat.ts` | Feita |
| T5: lembranças fixas | MEM-42, MEM-43 | `store.ts`, `recall.ts` | Feita |
| T6: guardar, confirmar e recusar sugestões | MEM-34, MEM-38 a MEM-40 | `store.ts` | Feita |
| T7: telas | MEM-01, MEM-03 a MEM-05, MEM-18 a MEM-26, MEM-37, MEM-38, MEM-42, MEM-43 | `features/memory` | Feita. Falta ver no celular |
| T8: voz | MEM-06 | `features/voice`, thread de otimização | A fazer |
| T9: junção com o cache KV | MEM-14 e MEM-17 depois do corte, MEM-21 nos arquivos de cache, MEM-50 | `engine.ts`, thread de performance | Espera a branch `refactor/ai-kv-cache-tiers` |
| T10: análise que gera sugestões | MEM-32, MEM-33, MEM-35, MEM-36, MEM-41 | A definir | Espera T9 e a comparação de modelos |
| T10a: comparar modelos, incluindo apontar o trecho a lembrar | MEM-34 | `scripts/comparar-modelos.py` | Rodando no PC |
| T11: medir no celular | Success Criteria | `perf:android` | Espera o celular |
| T12: busca por significado | MEM-44, MEM-45 | - | Decidir com perguntas reais |

## Medida da busca

100 lembranças e 80 perguntas fictícias em português, em `tests/unit/shared/memory/fixture.ts`. A lembrança certa entre as 3 primeiras:

- 29 de 30 nas perguntas usadas para ajustar a busca;
- 27 de 30 nas perguntas separadas para a medida final;
- 0 de 20 perguntas sem relação trouxeram alguma lembrança.

As frases foram escritas pela mesma pessoa que programou a busca, e muitas repetem uma palavra da lembrança. O uso real deve acertar menos.
