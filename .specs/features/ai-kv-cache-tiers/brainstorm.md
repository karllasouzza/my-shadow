# Brainstorm: cache KV em camadas para o My Shadow

**Data**: 2026-12-23 · **Base de código**: PR 182 · **Aparelho**: POCO 22111317PG, Snapdragon 695 (2 núcleos rápidos a 2,2 GHz e 6 lentos a 1,8 GHz), 7,3 GB de RAM, Android 14

## Conclusão

O maior ganho não exige motor novo nem Rust. O app relê a conversa inteira a cada mensagem, porque usa o modo paralelo do llama.rn, que apaga o cache KV antes de cada pedido. O modo comum da mesma biblioteca já reaproveita o que é igual ao pedido anterior, e já sabe salvar e carregar esse cache em arquivo. Recomendo a abordagem A: cache em duas camadas (RAM e armazenamento) sobre o llama.rn, mais o ajuste de núcleos e de memória.

## O que foi medido no celular

Programa em `evidence/kvbench.cpp`, ligado à mesma biblioteca nativa que o app instala (llama.rn 0.12.0-rc.9). Modelo Qwen3 0.6B Q4_K_M, sem GPU, contexto de 2.048 tokens. Saída bruta em `evidence/baseline-2026-12-23.txt`.

**Tempo para ler uma conversa já existente mais 48 tokens novos**

| Conversa anterior | Hoje, relendo tudo | Ajustes novos, relendo tudo | Cache na RAM | Cache em arquivo |
| ---: | ---: | ---: | ---: | ---: |
| 256 tokens | não medido | 5,3 s | 1,0 s | 1,1 s |
| 512 tokens | 16,9 s | 11,8 s | 1,4 s | 1,5 s |
| 1.024 tokens | 52,1 s | 30,6 s | 2,1 s | 2,3 s |

"Hoje" usa os valores que o código do PR 182 calcula para este aparelho: 5 threads e sem reorganização dos pesos. As três últimas colunas usam 2 threads e pesos reorganizados.

**Threads e reorganização dos pesos (128 tokens de entrada, 24 gerados, média de 2 a 4 rodadas)**

| Configuração | Leitura | Geração | RAM do processo |
| --- | ---: | ---: | ---: |
| 5 threads, sem reorganização (hoje) | 42,9 tok/s | 15,1 tok/s | 660 MB |
| 2 threads, sem reorganização | 33,7 tok/s | 19,3 tok/s | 659 MB |
| 6 threads, com reorganização | 77,6 tok/s | 21,0 tok/s | 907 MB |
| **2 threads, com reorganização** | **63,1 tok/s** | **24,9 tok/s** | **907 MB** |

- Salvar 1.024 tokens gera 59,5 MB e leva 75 ms, mais cerca de 300 ms para confirmar a gravação. Carregar leva 203 ms.
- O cache ocupa 60.945 bytes por token neste modelo. A fórmula por metadados (camadas × cabeças KV × dimensões × 34/32) dá 60.928.
- Com 8 threads, uma das duas rodadas caiu para 3,4 tok/s na geração.
- O primeiro token gerado depois do cache, em RAM ou em arquivo, foi igual ao da leitura completa nos cinco testes.

**Limites destas medidas**: motor isolado, sem a interface do app; um modelo; os testes de cache rodaram uma vez por tamanho; o celular estava a 37 °C e carregando, então parte da lentidão a 1.024 tokens pode ser aquecimento.

## Problemas encontrados no código

1. **O cache é apagado a cada mensagem.** `engine.ts` liga o modo paralelo e `stream.ts` usa `context.parallel.completion`. Em `rn-slot.cpp`, `load_prompt` limpa a memória quando não recebe um arquivo de estado. A versão 0.13.0 faz o mesmo, então atualizar a biblioteca não resolve. Cada volta de uma ferramenta também relê tudo.
2. **A "memória livre" não é a memória livre.** `device.ts` calcula total menos `getUsedMemory()`, que no Android devolve só a memória do próprio app. O aparelho tinha entre 1,5 e 1,9 GB disponíveis e o cálculo dá cerca de 6 GB. A decisão da Karlla de seguir a memória livre ainda não vale na prática.
3. **O número de núcleos é adivinhado pela RAM.** O resultado neste aparelho são 5 threads, que misturam núcleos rápidos e lentos.
4. **A reorganização dos pesos está desligada** (`no_extra_bufts: true`).
5. **Nada limita o tamanho da conversa.** Quando ela passa do contexto, a geração para ou falha.
6. **A GPU é adivinhada pela marca.** O llama.rn só carrega a biblioteca com OpenCL em processadores com `i8mm`, que este não tem.

## O que vem de cada referência

| Referência | Ideia | Serve aqui? |
| --- | --- | --- |
| [Strata, motor](https://github.com/Niko1221/Strata) (MIT, sem versão Android) | Continua a conversa viva e lê só o que é novo; guarda conversas paradas na RAM e, depois, no SSD; grava após um tempo ocioso; só regrava se a conversa avançou | **Sim.** É o modelo do que propomos, refeito para Android |
| Strata, motor | Dividir modelos MoE enormes entre GPU, RAM e SSD; pular camadas finais em textos longos (KVA) | Não. Depende de GPU de mesa e de modelos específicos |
| [Strata, artigo (OSDI 2026)](https://arxiv.org/abs/2508.18572) | Cache em camadas; carregar o cache enquanto outra tarefa roda | **Em parte.** As camadas sim; o agendamento de muitos usuários não |
| [Cache em disco da DeepSeek](https://api-docs.deepseek.com/guides/kv_cache) | Gravar o prefixo no fim da entrada e da resposta, e informar acertos e erros do cache | **Sim.** Vira a camada de arquivo e as métricas |
| [MLA, DeepSeek-V2](https://arxiv.org/abs/2405.04434) | Atenção que comprime o KV | **Não em Qwen, Llama ou Gemma.** Faz parte do treino do modelo. Os "DeepSeek R1 Distill" do catálogo são Qwen e Llama, sem MLA |
| [LLMS](https://arxiv.org/abs/2403.11805) | Separar a memória do app da memória das conversas e trocar pedaços comprimidos | **Em parte.** Usamos a separação por conversa, sem pedaços |
| [Agent Memory Below the Prompt](https://arxiv.org/abs/2603.04428) | Cache quantizado persistido por agente; até 136 vezes menos espera em Mac | **Sim.** Confirma a camada de arquivo com KV quantizado |
| [mzCache (MobiCom 2026)](https://arxiv.org/abs/2609.01338) | Remoção e restauração finas da memória, feito sobre llama.cpp no Android | Mais tarde. Exige alterar o motor nativo |
| [KVSwap](https://arxiv.org/abs/2511.11907) | KV no armazenamento durante a geração | Não. Vale para contextos de dezenas de milhares de tokens; aqui o KV de 4.096 tokens ocupa 238 MB |
| [LLMs em celulares comuns](https://arxiv.org/abs/2410.03613) | Usar só os núcleos rápidos | **Sim.** Confirmado na medição de geração |

## Abordagens

### A. Camadas sobre o llama.rn (recomendada)

Trocar o modo paralelo pelo modo comum, que mantém o cache na RAM, e usar `saveSession`/`loadSession` para guardar cada conversa em arquivo. O gerenciamento (de quem é o cache, quando gravar, limite de espaço, validade) fica em TypeScript, coberto por testes.

- **A favor**: ganho medido, pouco código, continua recebendo as atualizações do llama.cpp.
- **Contra**: uma conversa quente por vez na RAM; as outras voltam do arquivo.

### B. Módulo próprio em C++ sobre o llama.cpp

Módulo nativo com vários caches na RAM, pedaços compartilhados e carga por partes, como no mzCache.

- **A favor**: controle total; threads diferentes para leitura e geração.
- **Contra**: manter um fork do motor. Sobre a abordagem A, o ganho na volta a uma conversa seria de no máximo os 203 ms da carga.

### C. Gerenciador de cache em Rust

Rust via JNI para arquivos, índice e criptografia, com o llama.rn fazendo a inferência.

- **A favor**: segurança de memória e boa vazão em arquivos.
- **Contra**: nova cadeia de build e uma ponte a mais, sem tocar no gargalo. Nas medidas acima o tempo está na leitura e na geração, que são C++ otimizado para ARM e continuariam iguais.
- **Quando reconsiderar**: se o teste no app mostrar mais de 10% do tempo até a primeira palavra fora do motor nativo.

## Decisão pedida

Aprovar a abordagem A, detalhada em `spec.md`.
