# Documentos da Sombra

Textos que a Sombra escreve e guarda dentro do app: histórias, resumos, listas e notas. Servem para o que não cabe no contexto do modelo.

## O que são

- Ficam em um arquivo MMKV próprio, com AES-256 e chave no Keystore, como as conversas. Sem criptografia, o recurso fica desligado.
- São separados dos arquivos do celular, que continuam só para leitura.
- Cada um pertence à conversa em que foi escrito e é apagado com ela. A janela de excluir a conversa avisa quantos são.
- A pessoa vê, copia, volta à versão anterior e apaga em "O que a Sombra sabe" > "Documentos".
- Limites: 200 documentos de até 50 mil caracteres.

## Quem escreve

- **O modelo**, com `write_document`, `read_document` e `edit_document`. Escrever em um título que já existe na conversa acrescenta no fim; nunca substitui. As três ferramentas só entram no pedido quando a conversa fala de texto, história, lista ou resumo, ou já tem um documento, porque ocupam contexto.
- **A pessoa**, com o botão de guardar embaixo de uma resposta. Não depende do modelo.
- **O app**, pelas funções de `shared/documents`:

| Função | Uso |
| --- | --- |
| `createDocument({ title, text, conversationId })` | Começa um documento novo |
| `appendToDocument(id, text)` | Acrescenta uma parte no fim |
| `readDocument(id, { part, about })` | Lê uma parte de até 2.400 caracteres, por número ou assunto |
| `editDocument(id, { find, text })` | Troca um trecho, ou o texto todo sem `find` |
| `undoDocumentChange(id)` | Volta ao texto anterior |
| `deleteDocument(id)` | Apaga |

As funções devolvem `{ ok: false, reason }` em vez de lançar erro.

## Medir um modelo

```sh
bun scripts/listar-ferramentas.ts > ferramentas.json
python3 -I scripts/testar-documentos.py http://127.0.0.1:8080 ferramentas.json saida.json
```
