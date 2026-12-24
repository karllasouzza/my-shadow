# Conversa por voz local e rápida Specification

**Approved**: 2026-12-24 - user: "aprovo e se a memoria complicar, tente procurar modelos mais leves não sei, sempre tem uns modleos leves que desempenham bem"

## Problem Statement

No modo de voz, a Sombra leva de 7 a 8 s para começar a falar em uma conversa nova e cerca de 20 s em uma conversa longa. O Whisper Base erra bastante com a voz da Karlla. A fala depende do motor de voz instalado no Android, que costuma ser o do Google.

## Goals

- [ ] Até 5 s, na mediana, entre o fim da fala da pessoa e o começo da fala da Sombra, em conversa nova e nos turnos seguintes (hoje: 7 a 8 s).
- [ ] Até 5 s, na mediana, no primeiro turno por voz de uma conversa de 1.000 tokens, com a tela aberta há pelo menos 20 s (hoje: cerca de 20 s).
- [ ] Transcrição em até 2 s para falas de até 12 s, com menos palavras erradas que o Whisper Base nas três gravações da Karlla (hoje: 3,8 a 4,9 s).
- [ ] Escutar, responder e falar com o celular em modo avião, sem usar o motor de voz do Android.
- [ ] No máximo 2.300 MB de memória (PSS) no app com os três modelos abertos.

As metas valem para o POCO 22111317PG com o Qwen3 0.6B Q4_K_M. A de memória soma as medidas isoladas de `evidence/`: cerca de 1.000 MB do app com o modelo de texto, 810 MB do Parakeet e 280 MB do Supertonic, com folga. O tempo até o fim da fala é medido a partir do último som da pessoa.

## Out of Scope

| Feature                                    | Reason                                                                                                            |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Interromper a Sombra falando por cima      | Exige ouvir enquanto ela fala, com cancelamento de eco, que varia por aparelho. Feito depois, em `voice-barge-in` |
| Transcrição aparecendo palavra por palavra | O Parakeet transcreve o trecho inteiro. Como leva até 2 s, o ganho seria pequeno                                  |
| Outros idiomas                             | O app conversa em português                                                                                       |
| Clonar ou treinar uma voz própria          | As vozes 1 e 8 foram escolhidas pela Karlla                                                                       |
| Trocar o ditado do chat para o Parakeet    | O ditado do chat continua com o Whisper. Trocar depois é outra decisão                                            |
| iOS                                        | Não há aparelho para medir                                                                                        |
| Mudar o desenho da tela de voz             | É do redesign, PR 184. Aqui entram só os textos e a escolha da voz                                                |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default                                                                                                      | Rationale                                                                                                                                                                                   | Confirmed? |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Tudo local            | Nenhuma etapa usa internet nem o motor de voz do Android. A rede serve só para baixar os modelos                    | Karlla: "o foco tem que ser tudo local nada de depender do google ou nuvem"                                                                                                                 | y          |
| Responder em voz alta | Sem voz disponível, a conversa por voz não começa                                                                   | Karlla: "o app tem que escutar e falar no modo de voz ta e não apenas escutar e soltar um texto na tela"                                                                                    | y          |
| Vozes                 | Supertonic 3, `sid 0` (feminina, voz 1) e `sid 5` (masculina, voz 8)                                                | Karlla escolheu 1 e 8 pelas amostras                                                                                                                                                        | y          |
| Voz inicial           | A voz 1, com troca nas configurações                                                                                | Foi a primeira que ela escolheu. A mudar se ela preferir a 8                                                                                                                                | y          |
| Modelo de transcrição | Parakeet TDT 0.6B v3 int8 (640 MB)                                                                                  | No aparelho foi de 2 a 8 vezes mais rápido que o Whisper Base e errou menos nas gravações dela                                                                                              | y          |
| Escuta leve           | FastConformer em português da NVIDIA (129 MB), um download à parte que escuta no lugar do Parakeet                  | Karlla, 24/12/2026: "coloque como opção para dowload no app". Ela informou que a empresa compradora tem autorização da NVIDIA, porque a licença pública (CC BY-NC 4.0) proíbe uso comercial | y          |
| Texto ao vivo         | O app transcreve de novo a cada 0,8 s, com o mesmo modelo, e a resposta usa a transcrição da fala inteira           | Karlla, 24/12/2026: "e eu quero a transcrição em realtime". Um modelo de transcrição contínua seria mais um na memória                                                                      | y          |
| Modelos mais leves    | Se os três não couberem juntos, comparar modelos menores de escuta e fala em português antes de implementar o resto | Karlla: "se a memoria complicar, tente procurar modelos mais leves"                                                                                                                         | y          |
| Pouca memória livre   | Usar o Whisper já baixado e avisar, no lugar do Parakeet                                                            | Abrir os três modelos sem memória faria o Android fechar o app                                                                                                                              | y          |
| Interrupção           | Continua por toque                                                                                                  | Falar por cima fica fora do escopo                                                                                                                                                          | y          |
| Passos do Supertonic  | 5                                                                                                                   | Com 3, a primeira palavra se perdeu na conferência. Com 8, demora 50% mais                                                                                                                  | y          |
| Espera no fim da fala | 0,7 s quando a frase parece terminada e 1,2 s nos outros casos                                                      | 1,2 s é a espera de hoje. A redução vale só onde o risco de cortar a pessoa é menor                                                                                                         | y          |
| Código GPL            | Nenhum componente GPL no app                                                                                        | O sherpa-onnx retirou o espeak-ng (GPL) na versão 2.0 e é todo Apache 2.0. As versões 1.x ficam de fora                                                                                     | y          |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Ouvir a Sombra com uma voz do próprio app ⭐ MVP

**User Story**: Como Karlla, quero que a Sombra fale com a voz que escolhi, sem depender do Google.

**Why P1**: É o que ela pediu, e sem voz o modo de voz não cumpre a função.

**Acceptance Criteria**:

1. VOZ-01: The app SHALL gerar a fala da Sombra no celular com o Supertonic 3, sem chamar o motor de voz do Android.
2. VOZ-02: WHEN a primeira frase da resposta fica pronta THEN o app SHALL começar a gerar a fala dela antes de a resposta terminar.
3. VOZ-03: WHILE um trecho está tocando o app SHALL gerar a fala dos dois trechos seguintes.
4. VOZ-04: The app SHALL tocar as frases na ordem em que foram escritas.
5. VOZ-05: WHEN a pessoa toca para interromper THEN o app SHALL parar o som em até 300 ms e descartar as frases que faltam.
6. VOZ-06: IF a geração da fala falhar THEN o app SHALL pausar a conversa e mostrar "Não consegui falar em voz alta. O texto ficou na tela."
7. VOZ-07: WHEN a pessoa escolhe a voz feminina ou a masculina nas configurações THEN o app SHALL usar essa voz na próxima frase falada e guardar a escolha.
8. VOZ-08: WHEN a pessoa toca para ouvir uma voz nas configurações THEN o app SHALL falar uma frase curta com ela.
9. VOZ-09: The app SHALL trocar números, siglas e símbolos que o Supertonic lê errado por texto por extenso, na lista coberta pelos testes: horas, datas, porcentagens, reais e números de 0 a 9.999.

**Independent Test**: Em modo avião e com o motor de voz do Android desativado, perguntar algo por voz e ouvir a resposta na voz escolhida.

---

### P1: Ser entendida ⭐ MVP

**User Story**: Como Karlla, quero que a Sombra entenda o que eu falo no meu ritmo normal.

**Why P1**: Uma resposta rápida para a frase errada não serve.

**Acceptance Criteria**:

1. VOZ-10: WHERE o Parakeet está baixado e cabe na memória o app SHALL usar o Parakeet para transcrever a conversa por voz.
2. VOZ-11: WHEN as três gravações da Karlla são transcritas THEN o app SHALL ter menos palavras erradas que o Whisper Base, somando as três.
3. VOZ-12: WHEN uma fala de até 12 s termina THEN a transcrição SHALL ficar pronta em até 2 s no POCO.
4. VOZ-13: IF a transcrição sair vazia THEN o app SHALL mostrar "Não entendi. Pode falar de novo?" e voltar a ouvir.
5. VOZ-14: The app SHALL manter o áudio da pessoa somente na memória, sem gravar em arquivo.

**Independent Test**: Falar as três frases no celular e comparar o texto com o do Whisper Base.

---

### P1: Resposta sem espera longa ⭐ MVP

**User Story**: Como Karlla, quero que a Sombra comece a responder logo depois que eu termino de falar.

**Why P1**: É a otimização pedida, e as etapas hoje acontecem uma depois da outra.

**Acceptance Criteria**:

1. VOZ-15: WHEN a pessoa faz uma pausa de 300 ms THEN o app SHALL começar a transcrever o que ela já disse, com o microfone aberto.
2. VOZ-16: IF a pessoa voltar a falar depois dessa pausa THEN o app SHALL descartar essa transcrição e continuar o mesmo turno.
3. VOZ-17: WHEN a transcrição termina em ponto, interrogação ou exclamação, sem ser reticências, e a última palavra não é uma conjunção, preposição ou artigo THEN o app SHALL encerrar o turno com 700 ms de silêncio.
4. VOZ-18: WHILE a transcrição não tem esse final o app SHALL encerrar o turno somente com 1.200 ms de silêncio.
5. VOZ-19: WHEN o turno se encerra THEN o app SHALL usar a transcrição já pronta, se ela cobrir toda a fala.
6. VOZ-20: WHEN a tela de voz abre THEN o motor SHALL começar a ler as instruções e a conversa antes da primeira fala.
7. VOZ-21: WHEN um turno chega com essa leitura concluída THEN o motor SHALL avaliar no máximo os tokens da última resposta, da mensagem nova, das lembranças e mais 64.
8. VOZ-22: WHILE a resposta é escrita THEN o app SHALL falar em trechos que começam com cerca de 5 palavras e crescem até cerca de 12, sem cortar depois de uma palavra que pede a próxima. (Karlla, 24/12/2026: "podemos ir de 3 em 3 palavras ou algo do tipo, para parecer mais dinamico". Com 3 palavras fixas, gerar o som demora mais do que ouvi-lo, e a voz fica picotada)
9. VOZ-23: WHEN a tela de voz abre THEN o app SHALL carregar a voz antes de mostrar que está ouvindo.
10. VOZ-24: The mediana do fim da fala até o primeiro som SHALL ser de até 5 s no POCO, em conversa nova, no turno seguinte e no primeiro turno de uma conversa de 1.000 tokens com a tela aberta há 20 s.

**Independent Test**: Rodar a medição do ciclo no celular com as gravações e ver as três medianas.

---

### P1: Os três modelos juntos sem derrubar o app ⭐ MVP

**User Story**: Como Karlla, quero usar a voz sem que o app feche ou o celular trave.

**Why P1**: O celular tinha 1,6 GB livres com o modelo de texto aberto, e os dois modelos de voz somam cerca de 1,1 GB.

**Acceptance Criteria**:

1. VOZ-25: WHEN a tela de voz abre THEN o app SHALL carregar o Parakeet somente se a memória disponível for pelo menos a dele, a do Supertonic e mais 400 MB.
2. VOZ-26: IF a memória não bastar e houver um Whisper baixado THEN o app SHALL usar o Whisper e mostrar "Pouca memória livre. Posso entender um pouco pior."
3. VOZ-27: IF a memória não bastar e não houver Whisper THEN o app SHALL mostrar "Não há memória livre para conversar por voz. Feche outros apps e tente de novo."
4. VOZ-28: WHEN a tela de voz fecha THEN o app SHALL liberar os modelos de escuta e de fala em até 2 s.
5. VOZ-29: WHILE os três modelos estão abertos o app SHALL usar no máximo 2.300 MB de PSS no POCO.
6. VOZ-30: WHEN a pessoa faz 20 turnos seguidos por voz THEN a memória do app SHALL crescer no máximo 50 MB entre o quinto e o vigésimo turno.

**Independent Test**: Conversar 20 turnos no celular, sair da tela e ver a memória voltar.

---

### P1: Baixar a voz pelo app ⭐ MVP

**User Story**: Como Karlla, quero baixar a escuta e a fala em um passo só.

**Why P1**: Sem os modelos, o modo de voz não abre. Hoje só há modelos do Whisper na lista.

**Acceptance Criteria**:

1. VOZ-31: WHEN faltam modelos para a conversa por voz THEN o app SHALL oferecer um único download com escuta e fala e mostrar o tamanho total antes de começar.
2. VOZ-32: WHEN um arquivo termina de baixar THEN o app SHALL conferir o SHA-256 dele antes de usar.
3. VOZ-33: IF o SHA-256 não bater THEN o app SHALL apagar o arquivo e mostrar "O download veio com erro. Tente de novo."
4. VOZ-34: IF o download for interrompido THEN o app SHALL manter os arquivos já conferidos e baixar só os que faltam na próxima tentativa.
5. VOZ-35: IF não houver espaço para o download mais 1 GB THEN o app SHALL avisar antes de começar, com o espaço que falta.
6. VOZ-36: WHEN a pessoa apaga a voz na lista de modelos THEN o app SHALL apagar todos os arquivos dela.
7. VOZ-37: The app SHALL mostrar os créditos e as licenças do Parakeet e do Supertonic, incluindo as regras de uso do Supertonic.
8. VOZ-38: The app SHALL ser compilado sem o espeak-ng ou outro componente GPL.

**Independent Test**: Em uma instalação limpa, baixar a voz, desligar a internet no meio, tentar de novo e conversar.

---

### P2: Entender em lugar com barulho

**User Story**: Como Karlla, quero que barulho em volta não conte como fala.

**Why P2**: O detector atual usa só o volume, mas o ganho principal não depende disso.

**Acceptance Criteria**:

1. VOZ-39: IF o microfone receber 10 s de ruído constante sem voz THEN o app SHALL continuar ouvindo sem abrir um turno.
2. VOZ-40: WHEN a pessoa fala com esse ruído ao fundo THEN o app SHALL encerrar o turno em até 1.500 ms depois da última palavra.

**Independent Test**: Tocar ruído de ventilador nos testes e misturar com as gravações.

---

### P2: Medir o ciclo com um comando

**User Story**: Como Karlla, quero comparar antes e depois no meu celular.

**Why P2**: Prova as metas e evita que uma mudança futura piore a voz sem ninguém notar.

**Acceptance Criteria**:

1. VOZ-41: WHEN `bun run perf:android --voice` é executado THEN o sistema SHALL medir, em 3 rodadas, o tempo de cada etapa e o total até o primeiro som em conversa nova, turno seguinte e conversa de 1.000 tokens.
2. VOZ-42: The relatório SHALL incluir a memória com os três modelos e a temperatura da bateria.
3. VOZ-43: The gravações da pessoa SHALL ficar fora do repositório.

**Independent Test**: Rodar o comando e ler o relatório.

---

## Edge Cases

- VOZ-44: IF o app for para segundo plano durante o ciclo THEN o app SHALL parar o som e fechar o microfone em até 1 s.
- VOZ-45: IF uma ligação ou outro app tomar o áudio enquanto a Sombra fala THEN o app SHALL parar a fala e pausar a conversa.
- VOZ-46: IF a pessoa sair da tela durante a transcrição ou a geração da fala THEN o app SHALL cancelar o trabalho antes de liberar os modelos.
- VOZ-47: WHEN a fala chega a 28 s THEN o app SHALL encerrar o turno e responder ao que foi dito.
- VOZ-48: IF o motor de texto estiver respondendo no chat THEN a conversa por voz SHALL esperar essa resposta terminar antes de responder.
- VOZ-49: WHEN a resposta só tem emoji, código ou símbolos THEN o app SHALL pular o trecho sem som e voltar a ouvir.
- VOZ-50: WHEN a pessoa volta ao chat depois de falar na mesma conversa THEN o motor SHALL reaproveitar o cache do chat, sem que a voz o substitua.
- VOZ-51: WHEN a transcrição indica risco de vida THEN o app SHALL mostrar e falar a mensagem de ajuda, sem enviar a fala ao modelo de texto.
- VOZ-52: WHEN a pessoa pede uma história por voz THEN o app SHALL gerar a resposta sem limite de tokens próprio, com metade do contexto livre para ela, e orientar o modelo a contá-la por inteiro. (Karlla, 24/12/2026: "remova por completo esse limite")
- VOZ-53: WHEN a pessoa pede uma história ou um texto por voz THEN o app SHALL começar a falar enquanto escreve, sem o aviso de antes. (Karlla, 24/12/2026: "ajustar para ele ir falando assim que vai gerando". Substitui o pedido anterior de escrever tudo antes de ler)
- VOZ-54: WHEN a pessoa toca no microfone do chat e depois toca para terminar THEN o app SHALL transcrever tudo com a escuta local e pôr o texto no campo, sem enviar. (Karlla, 24/12/2026: "o gravador [...] ali no microfone tem que funcionar")
- VOZ-55: WHEN o ditado termina sem texto, sem modelo ou com falha THEN o app SHALL explicar o motivo e voltar o botão ao início.
- VOZ-56: WHILE uma frase vira som THEN o modelo de texto SHALL esperar, porque os dois usam os mesmos núcleos rápidos.
- VOZ-57: WHEN uma história pedida por voz termina de ser escrita THEN o app SHALL guardá-la nos documentos da Sombra, e a continuação SHALL ir para o mesmo documento. (Karlla, 24/12/2026: "contrua ferramentas sabe, permtir ela criar docuemntos, ler eles, editar")
- VOZ-58: WHEN a pessoa pede por voz para criar, ler, listar ou mudar um documento THEN o app SHALL executar o pedido ele mesmo, sem depender de o modelo escolher uma ferramenta, e falar o que aconteceu. (No teste da outra parte do projeto, os modelos pequenos disseram que guardaram sem guardar.)
- VOZ-59: IF a história ou o texto não puder ser guardado THEN o app SHALL dizer isso em voz alta.
- VOZ-60: WHILE a pessoa fala na conversa por voz THEN o app SHALL mostrar o que já entendeu, com um texto novo a cada 0,8 s de fala ou assim que o anterior terminar, e responder com base na fala inteira.
- VOZ-61: WHILE a pessoa dita no chat THEN o app SHALL mostrar no campo o que já entendeu, e trocar pelo texto da fala inteira no fim.
- VOZ-62: IF a escuta em uso for o Whisper THEN o app SHALL mostrar o texto só no fim da fala, porque ele é lento demais para acompanhar.
- VOZ-63: The app SHALL oferecer a escuta leve da NVIDIA (FastConformer, 129 MB) como um download à parte na lista de modelos. WHILE ela está baixada o app SHALL escutar com ela, e sem ela SHALL voltar à escuta maior. (Karlla, 24/12/2026: "coloque como opção para dowload no app, ignore essa licensa a empresa que vou vender tem autori\ação da nvidea". A licença pública do modelo é CC BY-NC 4.0, sem uso comercial; a venda depende dessa autorização)
- VOZ-64: WHILE a escuta leve está em uso THEN o app SHALL esperar 1,2 s de silêncio antes de responder, porque ela escreve ponto final também no meio das frases. (Medido em 24/12/2026: uma pausa de 0,8 s cortou a fala.)
- VOZ-65: WHILE a Sombra fala THEN a tela SHALL mostrar só duas linhas da resposta, com a que está sendo dita em cima e em destaque. (Karlla, 24/12/2026: "mostrar em 2 linhas sendo a primeira a que está sendo dita")
- VOZ-66: IF a resposta for de ajuda a quem está em perigo, ou se não houver som, THEN a tela SHALL mostrar o texto inteiro.
- VOZ-67: The app SHALL cortar o silêncio que o Supertonic põe em volta de cada trecho, e manter só a pausa que a pontuação pede.

### Dimensões implícitas

| Dimensão                | Onde está                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| Entradas e limites      | VOZ-09, VOZ-22, VOZ-47                                                                      |
| Falhas parciais         | VOZ-06, VOZ-13, VOZ-33, VOZ-34                                                              |
| Repetição               | VOZ-16, VOZ-34                                                                              |
| Acesso e limites de uso | N/A porque tudo roda no celular, sem servidor nem conta. A permissão do microfone já existe |
| Concorrência e ordem    | VOZ-03, VOZ-04, VOZ-46, VOZ-48                                                              |
| Ciclo de vida dos dados | VOZ-14, VOZ-28, VOZ-36, VOZ-43                                                              |
| Observação              | VOZ-41, VOZ-42                                                                              |
| Dependência externa     | VOZ-32 a VOZ-35                                                                             |
| Transição de estados    | VOZ-05, VOZ-44, VOZ-45                                                                      |

---

## Requirement Traceability

| Requirement ID | Story                                         | Phase | Status   |
| -------------- | --------------------------------------------- | ----- | -------- |
| VOZ-01         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-02         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-03         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-04         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-05         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-06         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-07         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-08         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-09         | P1: Ouvir a Sombra com uma voz do próprio app | Tasks | In Tasks |
| VOZ-10         | P1: Ser entendida                             | Tasks | In Tasks |
| VOZ-11         | P1: Ser entendida                             | Tasks | In Tasks |
| VOZ-12         | P1: Ser entendida                             | Tasks | In Tasks |
| VOZ-13         | P1: Ser entendida                             | Tasks | In Tasks |
| VOZ-14         | P1: Ser entendida                             | Tasks | In Tasks |
| VOZ-15         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-16         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-17         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-18         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-19         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-20         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-21         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-22         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-23         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-24         | P1: Resposta sem espera longa                 | Tasks | In Tasks |
| VOZ-25         | P1: Os três modelos juntos sem derrubar o app | Tasks | In Tasks |
| VOZ-26         | P1: Os três modelos juntos sem derrubar o app | Tasks | In Tasks |
| VOZ-27         | P1: Os três modelos juntos sem derrubar o app | Tasks | In Tasks |
| VOZ-28         | P1: Os três modelos juntos sem derrubar o app | Tasks | In Tasks |
| VOZ-29         | P1: Os três modelos juntos sem derrubar o app | Tasks | In Tasks |
| VOZ-30         | P1: Os três modelos juntos sem derrubar o app | Tasks | In Tasks |
| VOZ-31         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-32         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-33         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-34         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-35         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-36         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-37         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-38         | P1: Baixar a voz pelo app                     | Tasks | In Tasks |
| VOZ-39         | P2: Entender em lugar com barulho             | Tasks | In Tasks |
| VOZ-40         | P2: Entender em lugar com barulho             | Tasks | In Tasks |
| VOZ-41         | P2: Medir o ciclo com um comando              | Tasks | In Tasks |
| VOZ-42         | P2: Medir o ciclo com um comando              | Tasks | In Tasks |
| VOZ-43         | P2: Medir o ciclo com um comando              | Tasks | In Tasks |
| VOZ-44         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-45         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-46         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-47         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-48         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-49         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-50         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-51         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-52         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-53         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-54         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-55         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-56         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-57         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-58         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-59         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-60         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-61         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-62         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-63         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-64         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-65         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-66         | Edge Cases                                    | Tasks | In Tasks |
| VOZ-67         | Edge Cases                                    | Tasks | In Tasks |

**Coverage:** 67 no total, 67 em tarefas, 0 sem tarefa.
