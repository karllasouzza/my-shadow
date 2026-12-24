# Arquitetura dos módulos de IA

As telas usam cada módulo somente pelo `index.ts` dele. O lint recusa importações de arquivos internos.

| Módulo | Responsabilidade |
| --- | --- |
| `shared/device.ts` | Lê do aparelho a memória livre, a frequência dos núcleos e a GPU |
| `shared/ai/models` | Catálogo, download, carga e remoção de modelos |
| `shared/ai/text-generation` | Configuração do llama.rn, geração, janela de contexto e ciclo de ferramentas |
| `shared/ai/context-cache` | Arquivos com o contexto já lido de cada conversa |
| `shared/ai/tools` | Ferramentas, como a busca na web, e o pedido de permissão |
| `shared/ai/stt` | Voz para texto com o Whisper |
| `modules/ai-native` | Código Kotlin: memória, frequência dos núcleos e criptografia de arquivos |

Todas as funções que podem falhar devolvem o `Result` de `shared/utils/app-error.ts`, com um código de erro da mesma tabela.

## Contexto em camadas

Ler o histórico é a parte lenta de uma resposta. O motor guarda o que já leu em duas camadas:

1. **RAM.** O llama.rn compara o novo pedido com o contexto carregado e lê só o que mudou no fim. Há um contexto, o da conversa aberta.
2. **Arquivo.** Ao trocar de conversa ou sair do app, o contexto vai para um arquivo cifrado com AES-GCM. A chave fica no Android Keystore. Ao voltar, ele é lido em vez de recalculado.

Um arquivo só é usado se o modelo, a configuração e a versão do motor forem os mesmos. Se algo não bater ou a leitura falhar, o arquivo é apagado e a conversa é lida do zero. Os arquivos somam no máximo 512 MB e saem os mais antigos primeiro. Apagar uma conversa ou um modelo apaga os arquivos dele.

Depois de cada resposta, com um segundo sem pedidos, o motor já lê a resposta no formato em que ela aparece no próximo pedido. Uma nova mensagem interrompe essa preparação.

Quando a conversa passa do tamanho do contexto, as mensagens mais antigas saem do pedido em blocos e o chat avisa. O histórico salvo não muda.

## Caminho de uma mensagem

1. `useChat` chama `getTextEngine().generate()` com o histórico e o id da conversa.
2. O motor interrompe a preparação, troca de conversa se preciso e ajusta o histórico ao contexto.
3. O llama.rn lê os tokens que faltam e gera a resposta, enviada em eventos.
4. Se o modelo pedir uma ferramenta, o motor a executa e volta ao passo 3.
5. Sem memória, o modelo é recarregado com metade do contexto e o pedido é refeito uma vez.
