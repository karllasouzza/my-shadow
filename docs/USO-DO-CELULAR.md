# Uso do celular

O app percebe a rolagem de feeds sem fim e os apps que a pessoa queria usar e
deixou de lado. Só funciona no Android 9 ou mais novo.

| Parte | Onde |
| --- | --- |
| Contrato para as telas | `shared/app-usage` |
| Serviço, regras e avisos | `modules/app-usage/android` |

## Regras

- **Vídeo curto** (Reels, TikTok, Shorts): lista vertical, quase da altura da
  tela, com um item por vez. Conta o tempo e, por aproximação, os vídeos.
- **Outros feeds**: lista vertical grande, sem campo de texto na janela. O campo
  de texto é o que separa o feed de uma conversa.
- **Tempo**: só avança com rolagem. Um vídeo parado conta até 1 minuto, e 3
  minutos sem rolar recomeçam a contagem.
- **Aviso**: sai no limite escolhido (2 minutos de fábrica) e, sem resposta, de
  novo após 10 minutos. "Mais 5 min" adia, "Hoje não" cala o app até a
  meia-noite.
- **App esquecido**: no máximo um lembrete por dia, desligado de fábrica. O mesmo
  app só volta depois de outro período inteiro sem abrir.

## Permissões

| Permissão | Para quê |
| --- | --- |
| Serviço de acessibilidade | Perceber a rolagem, só nos apps escolhidos |
| Acesso ao uso | Tempo por app e apps esquecidos |
| Notificações | Mostrar os avisos |

Em um APK instalado fora da loja, o Android 13 ou mais novo pode bloquear as duas
primeiras até a pessoa tocar em "Permitir configurações restritas" na página do app.
Com a Proteção Avançada do Android 17 ligada, o serviço de acessibilidade não funciona.

## Play Store

A [regra da API de acessibilidade](https://support.google.com/googleplay/android-developer/answer/10964491)
permite regras fixas e proíbe um app que decide e age sozinho. Por isso:

- a IA não pode acionar o serviço nem escolher o que os botões fazem;
- `isAccessibilityTool` não pode ser declarado;
- a tela de aceite (`scrollDisclosure`) vem antes da configuração, separada das
  outras permissões;
- a publicação exige a declaração no Play Console, com vídeo da tela de aceite,
  da recusa e do recurso funcionando.

## Privacidade

O serviço recebe eventos só dos apps escolhidos e não lê o texto deles. Os dados
ficam em um arquivo cifrado, fora do backup do Android, por 90 dias.

## Testes

- Contrato: `bun test tests/unit/shared/app-usage`
- Regras e serviço: `./gradlew :app-usage:testDebugUnitTest`, na pasta `android`
  gerada pelo Expo
- Em aparelho: rolar Reels, TikTok e Shorts por 2 minutos; trocar mensagens no
  Instagram por 3 minutos, que não deve avisar; responder a cada botão.
