# Medir a performance no celular

A medição usa uma versão de teste, `com.myshadow.app.perf`, instalada ao lado do app. Ela só usa conversas fictícias e não abre nem altera o app de verdade.

## Instalar a versão de teste

Compile em uma cópia do repositório, para não trocar o identificador da sua pasta `android/`:

```bash
APP_VARIANT=perf npx expo prebuild --platform android
cd android && APP_VARIANT=perf ./gradlew :app:assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

## Medir

Deixe o celular conectado pelo USB, com a tela desbloqueada. Na primeira vez, envie um modelo:

```bash
bun run perf:android --model caminho/do/modelo.gguf --out relatorio.json
```

Para testar outro modelo do catálogo sem trocar o primeiro, use `--as` com o id dele. Com `--import`, ele também entra no app de teste e fica escolhido no chat:

```bash
bun run perf:android --model caminho/do/tucano.gguf --as tucano2-0.5b --import
bun run perf:android --as tucano2-0.5b --stories
```

Para testar outra escuta no lugar da que vem no pacote, passe a pasta dela, com os mesmos quatro nomes de arquivo. Com `off`, a do pacote volta:

```bash
bun run perf:android --listening pasta/do/modelo
bun run perf:android --listening off
```

São 3 rodadas, em cerca de 6 minutos. O JSON traz a mediana de cada cenário, com o tempo do motor separado do tempo do app, a memória e a temperatura da bateria.

```bash
bun run perf:check relatorio.json
```

O `perf:check` confere o relatório com as metas e não precisa do celular.
