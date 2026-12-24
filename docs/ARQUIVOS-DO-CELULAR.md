# Arquivos do celular

A Sombra procura e lê documentos do celular durante a conversa, quando a opção
está ligada. Tudo acontece no aparelho: nenhum nome, trecho ou texto de arquivo
é enviado para fora.

## Como funciona

| Parte | Onde |
| --- | --- |
| Lista os documentos e tira o texto deles | `modules/device-files` (Kotlin) |
| Contrato e acesso aos ajustes do Android | `shared/device-files/index.ts` |
| Busca por nome e conteúdo, leitura em partes | `shared/device-files/search.ts` |
| `search_files` e `read_file`, que o app chama | `shared/ai/tools/handlers/device-files.ts` |
| Opção de ligar e desligar | `shared/abilities` e `components/ability-switch` |

- Lê PDF, DOCX, ODT, PPTX, XLSX, TXT, MD, CSV e HTML. O PDF usa o PdfBox, dentro
  do app.
- A busca olha o nome de todos os documentos e abre os arquivos por até 8
  segundos: primeiro os de nome parecido, depois os mais recentes. A resposta da
  ferramenta diz quantos foram abertos.
- O texto lido fica só na memória, enquanto o app está aberto. Nada é gravado,
  a não ser o que a Sombra escrever na resposta, que fica na conversa.
- Cada parte lida tem até 2.400 caracteres, para caber no contexto do modelo.

## Acesso

Usa `MANAGE_EXTERNAL_STORAGE` (Android 11 ou mais novo), decisão da Karlla em
2026-12-24. Ao ligar a opção, o app abre os ajustes do Android se o acesso ainda
não foi dado. Sem ele, a opção aparece desligada. A permissão também
daria direito de escrita, mas o módulo só tem funções de leitura.

A alternativa é a pessoa escolher pastas (`ACTION_OPEN_DOCUMENT_TREE`), mas o
Android não deixa escolher Downloads nem a raiz do armazenamento. Para trocar,
basta outra implementação de `FileSource` em `shared/device-files/index.ts`.

### Play Store

A [regra do Google](https://support.google.com/googleplay/android-developer/answer/10467955)
exige uma declaração e só aceita o acesso amplo quando ele é central no app, como
em gerenciadores de arquivos e apps de busca no aparelho. Assistentes não são
citados, então há risco de recusa. Decidir isso antes de publicar.

## Limites

- Não lê páginas escaneadas nem fotos, porque não há reconhecimento de texto em
  imagem. Também não abre `.doc`, `.xls` e `.ppt` antigos, nem arquivos com senha.
- Em planilhas, datas podem aparecer como números, que é como o Excel as guarda.
- Arquivos privados de outros apps não são acessíveis em nenhum caso.
- O modelo não recebe as ferramentas de arquivo: o app reconhece o pedido
  (`features/chat/model/chat-request.ts`) e lê sozinho. Pedidos com outras
  palavras seguem como conversa comum. A voz ainda não faz isso.
- Em perguntas de saúde, o app mostra o trecho do arquivo sem passar pelo modelo.

## Testes

- `bun test --isolate tests/unit/shared/device-files tests/unit/shared/ai/tools`
- `./gradlew :device-files:testDebugUnitTest`, depois de `expo prebuild -p android`
