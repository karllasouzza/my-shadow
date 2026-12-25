# voice-proactive proofs

**HEAD**: 731e00d
**Tree**: clean
**Shell**: /bin/sh
**Result**: 38 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run voz / (pass) use-live-voice > encerra em 40 s de silêncio, também no mudo e em pausa (DES-01, DES-05)` | pass |
| C2 | `run voz / (pass) idle-clock > nunca encerra durante uma ação, e recomeça do zero depois dela (DES-01, DES-02)` | pass |
| C3 | `run voz / (pass) use-live-voice > os botões fora do app adiam o fim (DES-02)` | pass |
| C4 | `run voz / (pass) idle-clock > espera conferir um barulho e continua de onde estava (DES-02)` | pass |
| C5 | `run voz / (pass) idle-clock > conta de 10 a 0 nos últimos 10 s (DES-03)` | pass |
| C6 | `run voz / (pass) voice-screens > mostra a contagem em cima de Encerrar e na barra (DES-03)` | pass |
| C7 | `run voz / (pass) use-live-voice > encerra fora da tela aos 40 s (DES-04)` | pass |
| C8 | `run voz / (pass) idle-clock > vale também em pausa, pela hora do sistema (DES-05)` | pass |
| C9 | `run voz / (pass) use-live-voice > não encerra em 40 s com a ajuda na tela (DES-06)` | pass |
| C10 | `run voz / (pass) voice-screens > diz por que encerrou, quando a pessoa volta ao app (DES-07)` | pass |
| C11 | `run voz / (pass) voice-screens > anuncia a contagem uma vez, sem ler cada segundo (DES-08)` | pass |
| C12 | `run voz / (pass) use-live-voice > abre com um assunto, e só guarda quando a pessoa responde (PRO-01, PRO-05, P` | pass |
| C13 | `run voz / (pass) openings > segue a ordem dos assuntos (PRO-02)` | pass |
| C14 | `run voz / (pass) openings > não repete o tipo da última chamada nem o item de 14 dias (PRO-02)` | pass |
| C15 | `run voz / (pass) topics > só usa lembrança fixada, e com a memória ligada (PRO-02)` | pass |
| C16 | `run voz / (pass) openings > tem três frases por assunto, curtas e com uma pergunta (PRO-01, PRO-03)` | pass |
| C17 | `run voz / (pass) openings > cita até 12 palavras, sem parar no meio (PRO-03)` | pass |
| C18 | `run voz / (pass) openings > nunca abre com risco, doença ou remédio (PRO-04)` | pass |
| C19 | `run voz / (pass) topics > é neutra quando houve ajuda há menos de 7 dias (PRO-04)` | pass |
| C20 | `run ajuda / (pass) checkForHelp > o que o gato puxa depois não encerra a ajuda (PRO-04)` | pass |
| C21 | `run voz / (pass) voice-messages > a abertura guardada vai nas instruções, e não se repete (PRO-05)` | pass |
| C22 | `run voz / (pass) live-voice-session > diz a abertura em trechos, e avisa uma vez que começou (PRO-06)` | pass |
| C23 | `run chat / (pass) documentos > a última resposta não é o que o gato puxou na chamada (PRO-07)` | pass |
| C24 | `run voz / (pass) nudges > joga tudo fora quando a pessoa fala antes, e conta de novo depois (PRO-10, PRO-11)` | pass |
| C25 | `run voz / (pass) nudges > prepara aos 3 s, pergunta aos 10 e fica presente 12 depois (PRO-11, PRO-12)` | pass |
| C26 | `run voz / (pass) nudges > para depois de duas falas, mesmo sem som nenhum (PRO-13)` | pass |
| C27 | `run voz / (pass) nudges > depois da abertura, só diz que está presente (PRO-13)` | pass |
| C28 | `run voz / (pass) proactive > espera 20 s, com uma fala só, até a pessoa responder a uma (PRO-14)` | pass |
| C29 | `run voz / (pass) use-live-voice > só ouve quando a pessoa pede, e espera 3 min (PRO-15)` | pass |
| C30 | `run voz / (pass) nudges > não fala no mudo, com ajuda ou na contagem (PRO-16)` | pass |
| C31 | `run voz / (pass) proactive > tem frases curtas, sem repetir as últimas 10 (PRO-17, PRO-18)` | pass |
| C32 | `run voz / (pass) live-voice-session > fala numa pausa e volta a ouvir, sem perder quem fala por cima (PRO-19)` | pass |
| C33 | `run voz / (pass) live-voice-session > fecha o microfone na fala da pausa quando ouviria a si mesma (PRO-19)` | pass |
| C34 | `run voz / (pass) use-live-voice > pede uma pergunta curta ao modelo, sem guardar o pedido (PRO-20)` | pass |
| C35 | `run voz / (pass) proactive > não devolve pergunta a quem pede algo ou se despede (PRO-20)` | pass |
| C36 | `run voz / (pass) topics > desligado, só responde ao toque no widget (PRO-21)` | pass |
| C37 | `run voz / (pass) proactive > espera 15 s para quem corta mais de 30% depois de uma semana (PRO-22)` | pass |
| Build | `npx tsc --noEmit` | pass |

## Output

`Run voz` - exit 0

```
 shared/random-id.ts                         |    0.00 |   75.00 | 
 shared/safety/health.ts                     |  100.00 |  100.00 | 
 shared/safety/help.ts                       |  100.00 |  100.00 | 
 shared/safety/index.ts                      |  100.00 |   92.50 | 62-64
 shared/safety/normalize.ts                  |  100.00 |  100.00 | 
 shared/safety/patterns.ts                   |  100.00 |  100.00 | 
 tests/helpers/file-system.ts                |    0.00 |   33.87 | 9-12,16-27,30,33,36-37,44-48,54,57-63,68-75
 tests/helpers/native.ts                     |    0.00 |   36.13 | 40-43,46-48,51-52,55-79,94-115,123-124,136-153
 tests/setup.ts                              |   37.50 |   48.10 | 12-19,23-31,40-47,53,66-79
---------------------------------------------|---------|---------|-------------------

 262 pass
 0 fail
 1082 expect() calls
Ran 262 tests across 27 files. [19.13s]
```

`Run ajuda` - exit 0

```
 shared/safety/help.ts                      |  100.00 |  100.00 | 
 shared/safety/index.ts                     |  100.00 |  100.00 | 
 shared/safety/normalize.ts                 |  100.00 |  100.00 | 
 shared/safety/patterns.ts                  |  100.00 |  100.00 | 
 tests/helpers/file-system.ts               |    0.00 |   33.87 | 9-12,16-27,30,33,36-37,44-48,54,57-63,68-75
 tests/helpers/native.ts                    |    0.00 |   36.13 | 40-43,46-48,51-52,55-79,94-115,123-124,136-153
 tests/setup.ts                             |    0.00 |   21.05 | 12-19,23-31,40-47,51-55,60-62,66-79,85-96
 tests/unit/shared/safety/health-phrases.ts |  100.00 |  100.00 | 
 tests/unit/shared/safety/phrases.ts        |  100.00 |  100.00 | 
--------------------------------------------|---------|---------|-------------------

 452 pass
 0 fail
 464 expect() calls
Ran 452 tests across 1 file. [63.00ms]
```

`Run chat` - exit 0

```
 shared/safety/help.ts                                    |    0.00 |   96.36 | 79-80
 shared/safety/index.ts                                   |  100.00 |   95.00 | 68-69
 shared/safety/normalize.ts                               |  100.00 |   97.50 | 50-51
 shared/safety/patterns.ts                                |  100.00 |  100.00 | 
 shared/save-file/index.ts                                |  100.00 |   80.00 | 
 tests/helpers/file-system.ts                             |    0.00 |   33.87 | 9-12,16-27,30,33,36-37,44-48,54,57-63,68-75
 tests/helpers/native.ts                                  |   16.67 |   36.13 | 40-43,46-48,51-52,55-79,94-115,123-124,136-153
 tests/helpers/render-hook.ts                             |  100.00 |  100.00 | 
 tests/setup.ts                                           |   53.85 |   50.00 | 12-19,23-31,40-47,53,66-79
----------------------------------------------------------|---------|---------|-------------------

 192 pass
 0 fail
 1511 expect() calls
Ran 192 tests across 24 files. [1071.00ms]
```
