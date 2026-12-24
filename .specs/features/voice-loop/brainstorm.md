# Conversa por voz: brainstorm da otimização

Pedido da Karlla: "dispare pra seção de otimização criar as specs, implementar, testar todos os cenários e otimizar tudo o que conseguir".

Este documento separa o que o código mostra, o que as fontes dizem e o que ainda precisa ser medido no celular. Nenhum número do ciclo de voz foi medido até agora.

## Onde o tempo vai hoje

Entre a pessoa parar de falar e ouvir a primeira palavra, as etapas acontecem uma depois da outra.

| Etapa | O que o código faz | Custo |
| --- | --- | --- |
| Perceber o fim | Espera 1,2 s de silêncio (`turn-detector.ts`) | 1,2 s fixos |
| Fechar o microfone | Resolve na hora. Reabrir espera 300 ms (`microphone.ts`) | Só na volta a ouvir |
| Transcrever | Começa depois do silêncio, com 4 threads (`transcriber.ts`) | A medir |
| Ler o pedido | Texto de sistema próprio da voz e nenhum `conversationId` (`use-live-voice.ts`) | A medir. Não usa o cache em arquivo e perde o cache do chat |
| Escrever a primeira frase | Espera a primeira pontuação após 12 letras, ou 220 letras (`speech-text.ts`) | Cerca de 0,5 a 2 s a 23 tok/s |
| Começar a falar | `expo-speech` com a voz do Android | A medir |

## Ideias

### 1. Transcrever durante o silêncio
Começar a transcrição quando a pessoa faz uma pausa curta, cerca de 400 ms, sem esperar os 1,2 s. Se ela voltar a falar, o resultado é descartado. O tempo da transcrição fica escondido dentro da espera. É o maior ganho provável, sem perda de qualidade. O custo é bateria nas pausas no meio da fala.

### 2. Encurtar a espera quando a frase terminou
Com o texto já pronto, uma frase que termina em ponto ou pergunta pode encerrar a vez antes, e uma que termina em "e", "mas" ou "porque" espera mais. A Deepgram e a NVIDIA combinam o silêncio com o conteúdo e mantêm o silêncio como limite. O Smart Turn faz isso com um modelo próprio, mas um artigo mede 58,9% de recall na versão 3.2, e ele seria mais um modelo na memória.

### 3. Fazer o Whisper ler só o que foi falado
O Whisper sempre processa 30 s, mesmo com 3 s de fala. O parâmetro `audio_ctx` reduz isso, e o whisper.cpp cita cerca de 3 vezes mais velocidade com 512 no lugar de 1.500. O risco é real: a FUTO mediu o erro do small.en subindo de 2,8% para 79,7% com o contexto cortado conforme o áudio, e de volta a 16,5% com um modelo ajustado para isso. Só entra se a transcrição em português continuar igual nos nossos áudios, com uma folga mínima.

O whisper.rn não expõe esse parâmetro para o Whisper, nem na versão 0.7.4. Seria preciso um patch no C++.

### 4. Usar só os núcleos rápidos
O whisper.rn usa 4 threads. O aparelho tem 2 núcleos rápidos e 6 lentos, e no motor de texto 2 threads foram mais rápidas que 5. Basta passar `maxThreads`.

### 5. Reaproveitar o cache na voz
Passar o `conversationId` e deixar o começo do pedido igual entre uma fala e outra. A preparação entre mensagens, que já existe, passa a funcionar enquanto a Sombra fala e a pessoa ouve. O texto de sistema da voz é diferente do chat, então a primeira resposta por voz em uma conversa longa relê tudo: cerca de 19 s com 1.000 tokens. Saídas possíveis: ler esse começo assim que a tela abre, ou colocar o estilo da voz no fim do pedido.

### 6. Falar mais cedo
Aceitar um primeiro trecho menor, cortado também em vírgula, só na primeira frase. A voz do Android precisa ser aquecida ao abrir a tela.

### 7. Detector de fala com modelo
O detector atual usa só volume. O Silero VAD, que o whisper.rn já traz, separa voz de barulho. Ganha em lugares com ruído, e custa um modelo de cerca de 1 MB.

### 8. Interromper falando
Exige ouvir enquanto a Sombra fala, com cancelamento de eco. O Android oferece isso no modo de chamada (`VOICE_COMMUNICATION`), mas a qualidade varia por aparelho. Sem um teste no aparelho não dá para prometer.

### 9. Memória com os dois modelos
O modelo de texto usa cerca de 980 MB no app. Somar o Whisper ao abrir a voz e soltar ao sair já é o que o código faz. Falta medir a soma e o tempo para abrir.

## Meta provisória
O rascunho `001-local-ai-assistant` pede o ciclo completo em até 8 s. Em conversas entre pessoas, o intervalo médio entre as falas fica perto de 0,2 s (Stivers et al., PNAS 2009), o que não é alcançável aqui. A meta final sai da medição.

## O que medir antes da spec
1. Transcrição com 2, 4 e 8 s de fala, com 2 e 4 threads, modelos tiny e base.
2. O mesmo com `audio_ctx` reduzido, comparando o texto.
3. Primeira resposta por voz em conversa curta e longa.
4. Do `speak` até sair som.
5. Memória com os dois modelos, e tempo para abrir a tela.
6. Falas cortadas no meio, com pausas de 0,5 a 1,5 s.

## Fontes
- [Stivers et al., PNAS 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2705608)
- [FUTO whisper-acft](https://huggingface.co/futo-org/acft-whisper-small)
- [whisper.cpp, commit do `audio_ctx`](https://huggingface.co/spaces/Xenobd/whisper.cpp/commit/469988b2478743cd1869bbd0d077807feb7fe791)
- [Deepgram, detecção de fim de fala](https://deepgram.com/blog/turn-detection-voice-agents-silence-vad-semantic-models)
- [NVIDIA NeMo, troca de turnos](https://docs.nvidia.com/nemo/labs-voice-agent/about/core-concepts/speech-pipeline/turn-taking-backchannels)
- [Artigo com a medida do Smart Turn](https://arxiv.org/pdf/2609.05631)

## Decisões da Karlla (24/12/2026)
- Tudo local: "o foco tem que ser tudo local nada de depender do google ou nuvem".
- O modo de voz escuta e responde em voz alta, e não só mostra texto.
- Vozes: Supertonic 3, feminina `sid 0` ("voz 1") e masculina `sid 5` ("voz 8").

O Piper Dii ficou de fora pela licença (CC BY-NC-SA). O Kokoro depende do espeak-ng, que é GPL.
