# Documentos da Sombra

Textos que a Sombra escreve e guarda dentro do app: histórias, resumos, listas e notas. Servem para o que não cabe no contexto do modelo.

## O que são

- Ficam em um arquivo MMKV próprio, com AES-256 e chave no Keystore, como as conversas. Sem criptografia, o recurso fica desligado.
- São separados dos arquivos do celular, que continuam só para leitura.
- Cada um pertence à conversa em que foi escrito e é apagado com ela. A janela de excluir a conversa avisa quantos são.
- A pessoa vê, copia, volta à versão anterior e apaga em "O que a Sombra sabe" > "Documentos".
- Limites: 200 documentos de até 50 mil caracteres.

## Quem escreve

- **O app, a pedido na conversa**: `features/chat/model/chat-request.ts` reconhece frases como "escreva uma história e guarde em um documento", "acrescente arroz na lista de compras" ou "troque leite por café". Quando é preciso escrever, o modelo só escreve, e o app guarda. O que a pessoa dita é guardado palavra por palavra.
- **A pessoa**, com o botão de guardar embaixo de uma resposta. Não depende do modelo.
- **Outras partes do app**, como a voz, pelas funções de `shared/documents`:

| Função | Uso |
| --- | --- |
| `createDocument({ title, text, conversationId })` | Começa um documento novo |
| `appendToDocument(id, text)` | Acrescenta uma parte no fim |
| `readDocument(id, { part, about })` | Lê uma parte de até 2.400 caracteres, por número ou assunto |
| `editDocument(id, { find, text })` | Troca um trecho, ou o texto todo sem `find` |
| `undoDocumentChange(id)` | Volta ao texto anterior |
| `deleteDocument(id)` | Apaga |

As funções devolvem `{ ok: false, reason }` em vez de lançar erro.

## Por que não são ferramentas do modelo

Em 2026-12-24, medimos no PC três ferramentas (criar, ler e editar), com 5 tentativas em cada um de 10 casos. O Qwen3 0.6B acertou 20 de 50, e o Qwen3.5 0.8B, 9 de 50. Os dois não editaram nenhuma vez, e o 0.6B disse que guardou textos que não guardou. As ferramentas também levavam o pedido a cerca de 780 tokens, de um contexto de 2.048.

Por isso, o app executa e só afirma o que fez. Uma frase que ele não reconhece segue para o modelo como conversa comum. O mesmo vale para procurar e ler arquivos do celular, mas ali as ferramentas do modelo continuam como segunda opção.

O resumo de uma conversa junta as frases da pessoa, em ordem, sem o modelo. Medido no PC com o Qwen3 0.6B, em 10 tentativas por pedido, o melhor pedido deixou assuntos de fora em 2 e trocou o sentido em outras. Rever com um modelo maior.
