# Guia de Testes

Os testes rodam no [Bun](https://bun.sh), sem emulador nem aparelho.

```bash
bun install
bun run test        # todos os testes
bun run typecheck   # checagem de tipos (tsc --noEmit)
bun run test:watch  # roda de novo a cada mudança

# Um arquivo só (use `bun run test`: ele liga o --isolate)
bun run test tests/unit/shared/ai/manager.test.ts
```

## A cada PR

O GitHub Actions (`.github/workflows/ci.yml`) roda os testes e a checagem de tipos em todo PR e em todo push na `main`.

## Estrutura

```
tests/
├── setup.ts                  # simula os módulos nativos (carregado pelo bunfig.toml)
├── helpers/
│   ├── native.ts             # estado simulado: aparelho, disco, downloads, llama.rn, whisper.rn
│   ├── device-profile.ts     # perfis de aparelho por tier
│   └── render-hook.ts        # roda hooks sem renderizar componentes nativos
├── fixtures/                 # páginas salvas usadas nos testes da busca na web
└── unit/
    ├── features/
    │   ├── chat/             # conversas, mensagens, barra de mensagem e entrada por voz
    │   ├── history/          # lista de conversas
    │   └── model-management/ # tela de modelos
    └── shared/
        ├── device.test.ts    # detecção do aparelho
        └── ai/               # download e carregamento de modelos
            ├── stt/              # voz para texto (whisper.rn)
            ├── text-generation/  # motor de texto (llama.rn)
            └── tools/            # busca na web e outras ferramentas
```

Não há testes de integração, de componentes visuais nem E2E (Maestro).

## Escrever um teste

1. Crie um `*.test.ts` em `tests/unit/`, no mesmo caminho do módulo testado.
2. Importe o código real do app. Não copie a lógica para dentro do teste: a cópia continua passando quando o app quebra.
3. Chame `native.reset()` no `beforeEach` e ajuste `native.device`, `native.files` ou `native.llama` para montar o cenário.
4. Módulo nativo novo entra em `tests/setup.ts`. Evite `mock.module` para módulos do próprio app: o teste deixa de exercitar o código real e quebra quando o módulo muda de nome.

## Falhas conhecidas

Um defeito do app que ainda não foi corrigido fica em um teste `it.failing`, com um comentário `FALHA CONHECIDA`. O teste descreve o comportamento certo e passa enquanto o defeito existe. Quando o defeito é corrigido, ele falha: troque `it.failing` por `it`.

```bash
grep -rn -A 3 "FALHA CONHECIDA" tests
```

## Correção no whisper.rn

`patches/whisper.rn@0.5.5.patch` evita que o app feche ao abrir no Android quando o módulo nativo ainda não está pronto. O `bun install` aplica a correção, e dois testes em `stt/` conferem se ela está lá. Ao atualizar o `whisper.rn`, refaça a correção com `bun patch whisper.rn` ou remova-a se a versão nova já a tiver.

## Cobertura

`bun run test` mostra a cobertura no fim. Ela só conta os arquivos que algum teste importa, e não há mínimo exigido.
