# Como a configuração se adapta ao aparelho

A configuração é calculada em `shared/ai/text-generation/config.ts` a cada carga de modelo.

| Configuração | Como é escolhida |
| --- | --- |
| Modelo cabe? | 1,5 vez o arquivo precisa caber em 75% da memória do aparelho, já sem a parte do sistema |
| Contexto | Múltiplo de 256 entre 1.024 e 4.096 tokens. O cache ocupa até 256 MB ou um quinto da memória que sobrar, o que for maior |
| Tipo do cache | `f16` quando 1.024 tokens cabem, depois `q8_0` e por último `q4_0` |
| Reorganização dos pesos | Ligada quando sobra memória para a cópia, porque acelera a leitura. Nesse caso o arquivo não é mapeado, para não ficar duas vezes na RAM |
| Núcleos | Só os mais rápidos que a menor frequência. Os lentos atrasam os outros |
| Blocos de leitura | 64 tokens na CPU, que é o mínimo para o caminho rápido do `f16`, e 256 na GPU |
| GPU | Metal no iOS. No Android, só quando o llama.rn carrega o OpenCL |

A memória livre no Android é a `MemAvailable` do sistema, com 512 MB de reserva para o resto do app.

As medições que levaram a esses valores estão em `.specs/features/ai-kv-cache-tiers/evidence/`.
