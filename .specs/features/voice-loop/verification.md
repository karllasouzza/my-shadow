# voice-loop verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at fb3f9cf (o `HEAD` conferido é 8d449e4, que só muda `proofs.md` e `tasks.md`)
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | busca por `expo-speech` em `app`, `features`, `shared` e `package.json` | yes |
| C2 | `live-voice-session.test.ts` `fala a primeira frase com a resposta ainda sendo escrita` | yes |
| C3 | `speaker.test.ts` `gera a próxima frase enquanto a atual toca` | yes |
| C4 | `speaker.test.ts` `mantém a ordem quando a segunda fica pronta antes` | yes |
| C5 | `speaker.test.ts` `interromper para o som e descarta o resto` | no - confere que `stopSpeaking` foi chamado, não os 300 ms |
| C6 | `live-voice-session.test.ts` `pausa e avisa quando não consegue falar` | yes |
| C7 | `voice-choice.test.ts` `usa e guarda a voz escolhida` | yes |
| C8 | `voice-sample.test.ts` `toca uma frase curta com a voz tocada` | yes |
| C9 | `spoken-numbers.test.ts` `escreve por extenso o que a voz lê errado` | no - passa com "1 mês" virando "um metroês" e com "24/12/26" pela metade |
| C10 | `speech.test.ts` `usa a escuta completa quando cabe` | yes |
| C11 | `voice-report.mjs` `entende melhor que o Whisper Base` | yes |
| C12 | `voice-report.mjs` `transcreve em até 2 s` | yes |
| C13 | `live-voice-session.test.ts` `pede para repetir quando não entende` | yes |
| C14 | busca por gravação de arquivo em `SpeechEngine.kt` | no - olha um arquivo; não veria uma gravação em `microphone.ts` ou `dictation.ts` |
| C15 | `microphone.test.ts` `começa a transcrever em 300 ms de pausa` | yes |
| C16 | `microphone.test.ts` `descarta a transcrição quando a fala continua` | yes |
| C17 | `turn-detector.test.ts` `encerra em 700 ms quando a frase terminou` | no - chama `finishSooner()` direto; a regra da última palavra só tem três palavras testadas |
| C18 | `turn-detector.test.ts` `espera 1.200 ms quando a frase não terminou` | yes |
| C19 | `microphone.test.ts` `aproveita a transcrição da pausa` | yes |
| C20 | `engine-prepare.test.ts` `lê a conversa antes da primeira fala` | yes |
| C21 | `voice-report.mjs` `turno por voz avalia só o que é novo` | no - só olha o turno seguinte, sem lembranças nem ferramentas |
| C22 | `speech-text.test.ts` `começa a falar no primeiro trecho` | no - só a vírgula, sem o limite de 12 letras |
| C23 | `use-live-voice.test.tsx` `carrega a voz antes de ouvir` | yes |
| C24 | `voice-report.mjs` `começa a falar em até 5 s` | yes - e a prova falha |
| C25 | `speech.test.ts` `exige 400 MB de folga` | yes |
| C26 | `speech.test.ts` `usa o Whisper quando a memória não basta` | yes - o aviso está em `use-live-voice.test.tsx` `avisa que vai entender um pouco pior` |
| C27 | `voice-models.test.ts` `bloqueia sem memória e sem Whisper` | no - confere o código `memory`, não o texto do critério |
| C28 | `speech.test.ts` `libera os modelos ao fechar` | no - confere a chamada com o nativo simulado, não os 2 s nem a memória |
| C29 | `voice-report.mjs` `usa até 2.300 MB com os três modelos` | yes - e a prova falha |
| C30 | `voice-report.mjs` `não acumula memória em 20 turnos` | yes |
| C31 | `voice-pack.test.ts` `soma o tamanho dos arquivos` | no - confere a soma, não que a tela mostra o tamanho antes |
| C32 | `voice-pack.test.ts` `confere o SHA-256 antes de usar` | yes |
| C33 | `voice-pack.test.ts` `apaga o arquivo com erro` | yes |
| C34 | `voice-pack.test.ts` `baixa só o que falta` | yes |
| C35 | `voice-pack.test.ts` `avisa quando falta espaço` | yes |
| C36 | `voice-pack.test.ts` `apaga todos os arquivos` | yes |
| C37 | `voice-settings.test.ts` `credits both models with their licenses and the rules of use` | no - confere constantes, não que elas aparecem na tela, e não confere as regras |
| C38 | busca da versão 2 do sherpa-onnx em `expo-module.config.json` | yes |
| C39 | `turn-detector.test.ts` `ignora ruído constante` | no - um só volume, com o ruído presente desde o início |
| C40 | `turn-detector.test.ts` `encerra a fala com ruído ao fundo` | yes |
| C41 | `voice-report.mjs` `mede os três cenários em 3 rodadas` | no - conta as rodadas, não confere o tempo de cada etapa |
| C42 | `voice-report.mjs` `registra memória e temperatura` | yes |
| C43 | busca por gravações e textos no repositório | yes |
| C44 | `use-live-voice.test.tsx` `para ao ir para segundo plano` | no - confere as chamadas simuladas, não o limite de 1 s |
| C45 | `speaker.test.ts` `pausa quando outro app toma o áudio` | no - conta o aviso `onLostAudio`, não que a conversa pausa |
| C46 | `use-live-voice.test.tsx` `cancela o trabalho antes de liberar os modelos ao sair` | no - sai enquanto ouve, não durante a transcrição ou a geração da fala |
| C47 | `turn-detector.test.ts` `encerra em 28 s` | yes |
| C48 | `use-live-voice.test.tsx` `espera a resposta do chat` | yes |
| C49 | `speech-text.test.ts` `pula o que não tem palavras` | no - código em uma linha só; em várias linhas ele é falado |
| C50 | `engine-prepare.test.ts` `a voz não substitui o cache do chat` | yes |
| C51 | `use-live-voice.test.tsx` `fala e mostra a ajuda sem chamar o modelo` | yes |
| C52 | `use-live-voice.test.tsx` `conta uma história sem limite de tamanho` | no - confere `isLongReply: true`; `context-window.test.ts` testa a metade, mas nada testa a ligação entre os dois |
| C53 | `live-voice-session.test.ts` `avisa, escreve a história inteira e só então começa a ler` | yes |
| C54 | `use-voice-input.test.tsx` `grava, transcreve e entrega o texto` | yes |
| C55 | `use-voice-input.test.tsx` `volta ao início quando nada foi entendido` | no - a falha da transcrição não tem teste |
| C56 | busca por duas linhas no patch e em `SpeechEngine.kt` | no - prova que o texto existe, não que o modelo espera; a matriz pede medição no aparelho |
| C57 | `keep-story.test.ts` `guarda a história e junta a continuação` | no - só a continuação logo depois da história |
| C58 | `use-live-voice.test.tsx` `só oferece as ferramentas de documentos` | no - simula `chatTools`; `chat-tools.test.ts` testa o assunto só com "história" |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| **App.** VOZ-24 não é cumprido: 9.017 ms na conversa de 1.000 tokens, contra 5.000 | `proofs.md`, `Run voz`; em `voice-after.json`, 1,9 s até entender, 2,7 s até o texto e mais 4,4 s até o som | reduzir a espera entre o primeiro texto e o primeiro som, ou levar a meta à Karlla | |
| **App.** VOZ-29 não é cumprido: 2.425 MB no pico, contra 2.300 | `proofs.md`, `Run voz` | reduzir a memória, ou levar o limite à Karlla | |
| **App.** Sair da tela enquanto o modelo de texto abre deixa a escuta e a fala abertas (VOZ-28, VOZ-46) | `use-live-voice.ts:197-198` e `:249`: a liberação roda antes de `loadSpeech`, e o `if (!active) return` não libera. Exemplo: `release`, `load listening`, `load speaking` | liberar também quando a carga termina com a tela já fechada, e testar | 81588e2, teste de `voice-models` |
| **App.** Palavras com acento depois de um número viram medidas: "1 mês" vira "um metroês" (VOZ-09) | `spoken-numbers.ts:157`: o `\b` não conhece letras com acento. Também "3 médicos" ("três metrosédicos") e "1 lâmpada" ("um litroâmpada") | trocar o `\b` final por `(?![\p{L}\d])` com a opção `u`, e testar "1 mês" | 81588e2, C9 |
| **App.** Código em várias linhas é falado (VOZ-49) | `speech-text.ts:13` limpa cada trecho sozinho, e o corte em `\n` separa o código da abertura. Exemplo: falou "const other = dois;" e "return total;" | não cortar dentro de um bloco de código aberto, e testar com várias linhas | 81588e2, C49 |
| **App.** A continuação de uma história vai para outro documento quando há outra fala no meio (VOZ-57) | `use-live-voice.ts:133` e `:173` usam a última resposta, seja qual for. Depois de "Que bom que gostou!", `keepStory` criou um segundo documento, e o modelo recebeu essa frase como se fosse a história | procurar o último documento de história da conversa e continuar o texto dele | 81588e2, C57 |
| **App.** Pedidos comuns de continuação não são reconhecidos, e frases comuns viram pedido de história (VOZ-52, VOZ-53, VOZ-57) | `story-request.ts:7-18`. Falso: "Continua.", "Conta mais.", "Quero uma história.". Verdadeiro: "Eu gosto de ler histórias.", "Faz tempo que não estudo história.", "Me conta como foi a aula de história." | aceitar "continua" sozinho depois de uma história; exigir que o verbo peça a história; testar essas frases | 81588e2, testes de `story-request` |
| **App.** Ruído constante alto abre um turno, e um ventilador ligado em sala quieta também (VOZ-39) | `turn-detector.ts:88-93`: o limite para em 0,08. Exemplo: nível 0,081 abre no segundo quadro; 0,02 depois de silêncio abre um turno de 4 s | tratar volume sem variação como ruído, ou descartar o turno sem voz e seguir ouvindo; testar os dois casos | 81588e2, C39 |
| **App.** A lista de palavras que não terminam frase está incompleta (VOZ-17) | `turn-end.ts:2-8`: "após", "contra", "embora", "porém", "caso", "durante", "dum", "pros" e "neste" encerram em 700 ms | incluir as que não terminam frase (após, durante, neste, nesse, dum, pros, pras); decidir as ambíguas, porque "Vou embora." e "Esse é o caso." são frases completas | 81588e2, testes de `soundsFinished`; "embora" e "caso" ficaram de fora, porque também terminam frases |
| **App.** Datas com ano de dois dígitos ou mês de um dígito saem erradas (VOZ-09) | `spoken-numbers.ts:147`: "24/12/26" vira "vinte e quatro de dezembro/vinte e seis"; "5/3" vira "cinco/três" | aceitar os dois formatos e testar | 81588e2, C9 |
| **App.** Gênero errado em palavras femininas que não terminam em "a", e horas como "12:30h" ficam com algarismos (VOZ-09) | `spoken-numbers.ts:171-173` e `:148`: "1 vez" vira "um vez"; "12:30h" vira "doze:30h" | lista curta de femininas comuns (vez, noite, mãe, mulher) e `h` opcional depois dos minutos | 81588e2, C9 |
| **App.** O primeiro trecho conta caracteres, não letras (VOZ-22) | `speech-text.ts:37`: "Ah, sim, oi," tem 7 letras e foi aceito | contar só letras, ou corrigir a spec para "caracteres" | 81588e2, C22, a spec agora diz caracteres |
| **App, por leitura.** Um turno com ferramentas relê a conversa, porque a leitura ao abrir a tela não as inclui (VOZ-21, VOZ-58) | `use-live-voice.ts:203-209` não passa `tools`, e `:141` passa; `chat-tools.ts:50` diz que essa mudança relê tudo. Não medido | passar as mesmas ferramentas para `prepareConversation` e medir uma conversa que já tem documento | 81588e2, C58, a voz não usa mais ferramentas |
| **App, por leitura.** Se o documento não puder ser criado, a história não é guardada e ninguém é avisado (VOZ-57) | `keep-story.ts:30` ignora o resultado; `store.ts:135` recusa a partir de 200 documentos | avisar quando não guardar | 81588e2, C59 |
| **App, provável.** A memória quase não volta ao fechar (VOZ-28) | `voice-after.json`: 1.128 MB antes de abrir, 2.357 no turno 20 e 2.285 em `fechar`, lidos depois que `releaseSpeech()` terminou (`voice-scenarios.ts:62-64`, `android.mjs:156`). O sistema ainda pode devolver depois. `voice-report.mjs` não avalia `fechar` | repetir a leitura alguns segundos depois; se não cair, corrigir a liberação; avaliar tempo e memória ao fechar | 6ecb695, C28: de 2.291 para 1.024 MB com a conversa continuando por escrito |
| **App, por leitura.** Se outro app tomar o áudio entre duas frases, a Sombra o toma de volta e continua (VOZ-45) | `SpeechEngine.kt:176-181`: `takeFocus()` apaga `focusLost` e pede o áudio de novo, e só há pausa se o pedido for negado | entre frases da mesma resposta, devolver `lostAudio` quando `focusLost` já for verdadeiro; medir no aparelho | 81588e2, C45 e teste de `speaker` |
| **Teste.** C21 e C41 provam menos do que dizem | `voice-report.mjs:66` só usa o turno seguinte; `:102-106` conta rodadas | avaliar os três cenários e exigir os campos de cada etapa | 81588e2, C21, C41 |
| **Teste.** C5, C44 e C56 não medem o comportamento nativo | `speaker.test.ts:84-87` usa um nativo simulado; C56 é uma busca de texto. A matriz pede medição no aparelho | C5 medido no celular (até 47 ms); C44 e C56 seguem sem medida. Medir no aparelho o tempo até o silêncio, até fechar o microfone, e a pausa do texto | |
| **Teste.** C27, C31 e C37 não olham a tela | `voice-models.test.ts:27`, `voice-pack.test.ts:69`, `voice-settings.test.ts:80-89`. Os textos existem em `live-voice-screen.tsx:58` e `:64` e em `voice-settings.tsx:160` | testar o texto mostrado | 81588e2, C27, C31, C37 |
| **Teste.** C45 e C46 não cobrem o caso do critério | `speaker.test.ts:110` só conta o aviso; `use-live-voice.test.tsx:281-289` sai enquanto ouve | testar no hook a pausa ao perder o áudio, e a saída durante a transcrição e a fala | 81588e2, C45, C46 |
| **Teste.** C52 e C58 param no valor simulado | `use-live-voice.test.tsx:247` e `:269-272`; nada testa `engine.ts:690`, e `chat-tools.test.ts:44` só usa "história" | testar o corte no motor com `isLongReply`, e as palavras de VOZ-58 | 81588e2, C52, C58 |
| **Teste.** C14 e C55 deixam um caso de fora | C14 olha só `SpeechEngine.kt`; em `useVoiceInput.ts:95-97` a falha não tem teste. Li `microphone.ts`, `dictation.ts` e o gravador Android: nenhum grava em arquivo | incluir os arquivos de TypeScript na busca e testar a falha ao terminar | 81588e2, C14 e teste de `useVoiceInput` |
