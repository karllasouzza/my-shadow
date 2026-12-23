# Guia de Testes

Os testes rodam no [Bun](https://bun.sh), sem emulador nem aparelho.

```bash
bun install
bun run test        # todos os testes
bun run typecheck   # checagem de tipos (tsc --noEmit)
bun run test:watch  # roda de novo a cada mudança

# Um arquivo só
bun test tests/unit/shared/ai/manager.test.ts
```

## A cada PR

O GitHub Actions (`.github/workflows/ci.yml`) roda os testes e a checagem de tipos em todo PR e em todo push na `main`.

## Estrutura

```
tests/
├── setup.ts                  # simula os módulos nativos (carregado pelo bunfig.toml)
├── helpers/
│   ├── native.ts             # estado simulado: aparelho, disco, downloads, llama.rn
│   ├── device-profile.ts     # perfis de aparelho por tier
│   └── render-hook.ts        # roda hooks sem renderizar componentes nativos
└── unit/
    ├── features/
    │   ├── chat/model/chat-model.test.ts
    │   ├── chat/view-model/use-conversation.test.ts
    │   ├── history/use-history.test.ts
    │   └── model-management/use-models.test.ts
    └── shared/
        ├── device.test.ts
        └── ai/
            ├── manager.test.ts
            ├── model-loader.test.ts
            ├── model-paths.test.ts
            ├── model-validator.test.ts
            └── text-generation/
                ├── catalog.test.ts
                ├── config.test.ts
                ├── oom-detection.test.ts
                ├── runtime.test.ts
                └── think-tag-parser.test.ts
```

Não há testes de integração, de componentes visuais nem E2E (Maestro).

## Escrever um teste

1. Crie um `*.test.ts` em `tests/unit/`, no mesmo caminho do módulo testado.
2. Importe o código real do app. Não copie a lógica para dentro do teste: a cópia continua passando quando o app quebra.
3. Chame `native.reset()` no `beforeEach` e ajuste `native.device`, `native.files` ou `native.llama` para montar o cenário.
4. Módulo nativo novo entra em `tests/setup.ts`. Não use `mock.module` dentro de um teste nem para módulos do próprio app: no Bun ele vale para todos os arquivos de teste.

## Falhas conhecidas

Um defeito do app que ainda não foi corrigido fica em um teste `it.failing`, com um comentário `FALHA CONHECIDA`. O teste descreve o comportamento certo e passa enquanto o defeito existe. Quando o defeito é corrigido, ele falha: troque `it.failing` por `it`.

```bash
grep -rn -A 3 "FALHA CONHECIDA" tests
```

## Cobertura

`bun run test` mostra a cobertura no fim. Ela só conta os arquivos que algum teste importa, e não há mínimo exigido.
