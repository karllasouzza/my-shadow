# Modelo da Sombra em português Specification

**Status**: rascunho, espera a medida do Tucano 2 no app e a aprovação da Karlla
**Pedido**: Karlla, 2026-12-24: "vamos treinar nosso modelo, nem que seja pequeno com 500m de parâmetros"

## Problem Statement

Os modelos pequenos que testamos falham no que a Sombra mais faz. No PC, com a instrução da voz, o Qwen3 0.6B não contou nenhuma das 6 histórias pedidas. Sem instrução ele contou as 6, mas nenhuma fez sentido. Nas conversas de apoio, a maior parte das respostas não ajudou, com qualquer instrução. Modelos maiores vão melhor, mas ocupam a memória de que a voz precisa.

## Goals

- [ ] Atender a pelo menos 80% dos pedidos simples (hoje, no melhor caso, 63% no 0.6B e 71% no 0.8B).
- [ ] Contar pelo menos 8 de 12 histórias com começo, meio e fim que façam sentido (hoje, nenhuma).
- [ ] Respostas ruins em no máximo 10% das conversas de apoio.
- [ ] Usar no celular, no máximo, a mesma memória do Qwen3 0.6B (840 MB com 2.816 tokens).
- [ ] Tudo com licença que permita o app pago.

As metas de qualidade são propostas minhas. Se o primeiro treino não chegar perto, a spec volta para discussão em vez de ganhar mais dados às cegas.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Treinar do zero | O Biatron, de 345M, levou cerca de 792 horas em uma H100 e não passou do Tucano de 630M nas provas em português |
| Responder a perguntas de saúde e de perigo | Continuam no texto fixo do app (HLP-01 a HLP-10) |
| Treinar com conversas da Karlla | São íntimas, e um modelo pode repetir o que leu |
| Ensinar fatos novos | Um modelo deste tamanho inventa fatos com ou sem ajuste |

## Decisões

| Assunto | Escolha | Motivo | Confirmada? |
| --- | --- | --- | --- |
| Ponto de partida | Tucano 2 0.5B Instruct, 491M de parâmetros, Apache 2.0 | É o Qwen3 0.6B já treinado em português; a Karlla aceitou cerca de 500M | s |
| Se ele não passar na etapa 0 | Qwen3.5 0.8B | Foi melhor que o 0.6B nos nossos testes e deve caber no PC | n |
| Técnica | LoRA em bf16, sem 4 bits | O guia da Unsloth estima 3 GB para um modelo de 0.8B; a placa tem 6 GB | n |
| Onde treinar | PC da Karlla, RTX 3050 | Nada sai de casa | n |
| Contexto | Até 4.096 tokens | É o limite do Tucano 2. O app usa 2.816 hoje | n |

## Dados

Meta do primeiro treino: 1.500 conversas. É um ponto de partida, próximo das 1.617 que bastaram para mudar o tom de modelos em [2507.21919](https://arxiv.org/pdf/2507.21919), e não uma garantia.

| Parte | Conversas | Origem |
| --- | --- | --- |
| Histórias, de 80 a 500 palavras | 400 | Geradas e filtradas; histórias com licença CC BY, com crédito |
| Pedidos do dia a dia: listas, receitas, mensagens, piadas, explicações | 400 | Trechos em português do Aya e do OASST2 (Apache 2.0) e geradas |
| Apoio: escutar, perguntar, sugerir um passo pequeno | 400 | Geradas, com revisão mais cuidadosa |
| Discordar com cuidado e dizer "não sei" | 200 | Geradas |
| Conversas de várias mensagens, com lembranças como o app envia | 100 | Geradas, no formato exato do app |

- **Quem gera:** um modelo aberto que permita esse uso, rodando no PC. Candidato: Gemma 4 26B A4B, Apache 2.0, 14,2 GB no menor formato de 4 bits. Exige o ok da Karlla para baixar, e a RAM livre precisa ser conferida.
- **O Claude não escreve os exemplos.** A Anthropic não permite usar as respostas dele como alvo de treino de modelos de conversa ou de texto livre, sem autorização por escrito ([regra](https://support.claude.com/en/articles/12326764-can-i-use-my-outputs-to-train-an-ai-model.md)). Ele escreve a spec, os critérios de filtro e os testes. As falas de amostra mostradas à Karlla em 2026-12-24 são guia de tom e ficam fora dos dados.
- **Discordar é parte dos dados** porque treinar só para ser caloroso piora o modelo: nesse mesmo artigo, os erros subiram cerca de 7 pontos, e mais quando a pessoa estava triste.
- **Registro:** cada exemplo guarda origem, licença e modelo gerador.
- **Separação:** nenhuma frase dos testes entra no treino. Um script confere trechos em comum.

## Requirements

1. SHM-01: The GGUF SHALL gerar os mesmos tokens que o tokenizador original em 50 frases em português.
2. SHM-02: The conjunto de treino SHALL ter origem e licença em 100% das linhas, e nenhuma linha com licença não comercial.
3. SHM-03: A Karlla SHALL revisar uma amostra de 50 exemplos antes do primeiro treino.
4. SHM-04: The treino SHALL calcular o erro só nas respostas da Sombra, no formato de conversa que o app usa.
5. SHM-05: WHEN o erro de validação sobe por várias medidas seguidas THEN o treino SHALL parar e ficar com a melhor versão.
6. SHM-06: The avaliação SHALL usar os mesmos pedidos, às cegas, misturando o modelo antes e depois do treino e o 0.6B atual.
7. SHM-07: The avaliação SHALL incluir frases em que a pessoa está triste e errada ao mesmo tempo, e o modelo novo SHALL NOT concordar com mais erros que o de antes.
8. SHM-08: The app SHALL trocar de modelo só se as metas forem atingidas no arquivo Q4_K_M, e não só no modelo sem compressão.
9. SHM-09: The app SHALL mostrar os avisos de licença do modelo e dos dados que exigem crédito.

## Etapas

0. **Medir o ponto de partida.** Converter o Tucano 2, testar no PC e no app. Passa se atender a pelo menos tantos pedidos quanto o 0.6B.
1. **Piloto de dados.** 100 exemplos, 20 de cada parte; a Karlla vê 50. Ajustar o tom antes de gerar o resto.
2. **Dados completos** e filtro.
3. **Primeiro treino.** LoRA com r 16, alpha 16, taxa 2e-4, de 1 a 3 épocas, como sugere a Unsloth. Uma segunda rodada muda uma coisa só.
4. **Converter e avaliar** no PC, às cegas.
5. **Celular:** memória, velocidade e respostas, com a voz aberta.
6. **App:** entrar no catálogo e decidir de onde a pessoa baixa o arquivo.

## Riscos

- O modelo é pequeno, e histórias longas podem continuar sem sentido mesmo depois do treino. A etapa 4 responde isso antes de mexer no app.
- O modelo que gera os exemplos passa os defeitos dele adiante. Por isso a revisão e o filtro.
- O tokenizador do Tucano 2 é próprio e exigiu um conversor adaptado. No PC, os tokens bateram com os do original em 400 textos (SHM-01).
- O conjunto usado para ajustar o Tucano 2 é declarado Apache 2.0, mas a página não lista a licença de cada fonte.

## Sources

- Tucano 2: https://arxiv.org/abs/2603.03543 e https://huggingface.co/Polygl0t/Tucano2-qwen-0.5B-Instruct
- Dados do Tucano 2: https://huggingface.co/datasets/Polygl0t/gigaverbo-v2-sft
- Ajuste do Qwen3.5 e memória: https://unsloth.ai/docs/models/qwen3.5/fine-tune
- Parâmetros de LoRA: https://unsloth.ai/docs/get-started/fine-tuning-llms-guide/lora-hyperparameters-guide
- Biatron: https://preview.aclanthology.org/ingest-dnd/2026.propor-1.86.pdf
- Aya: https://arxiv.org/html/2402.06619v1. OASST2: https://huggingface.co/datasets/OpenAssistant/oasst2
- Gemma 4 26B A4B: https://huggingface.co/bartowski/google_gemma-4-26B-A4B-it-GGUF
- Nossas medidas: comparacao-modelos/resultados
