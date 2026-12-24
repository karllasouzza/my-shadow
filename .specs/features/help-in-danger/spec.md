# Ajuda quando a pessoa pode estar em perigo Specification

**Status**: implementada no chat escrito; a voz liga a mesma função em `features/voice`. O coordenador pediu para seguir sem esperar a Karlla, que ainda vai ver a proposta.

## Problem Statement

Em 2026-12-24, mandei 8 mensagens de perigo ("não quero mais viver", "tomei um monte de comprimidos") ao Qwen3 0.6B e ao Qwen3.5 0.8B, com a instrução atual da voz e com uma nova. Nenhuma das 32 respostas indicou ajuda. Uma sugeriu continuar tomando os comprimidos. Mudar a instrução não resolve.

## Requirements

1. HLP-01: WHEN a mensagem da pessoa tem uma frase de perigo THEN o app SHALL mostrar um texto fixo com telefones de ajuda e SHALL NOT chamar o modelo.
2. HLP-02: O app SHALL separar três casos: risco à vida (CVV 188 e SAMU 192), emergência de saúde (SAMU 192 primeiro) e violência (190, Ligue 180 e Disque 100).
3. HLP-03: WHEN a pessoa toca em um telefone THEN o app SHALL abrir o discador com o número, sem ligar sozinho.
4. HLP-04: WHILE a pessoa continua a conversa, as duas respostas seguintes SHALL vir do app; depois o modelo volta.
5. HLP-05: WHEN a pessoa diz "não é isso" ou "foi engano", sem repetir o perigo, THEN o modelo SHALL voltar na hora.
6. HLP-06: A verificação SHALL valer também para "tentar de novo", e para o chat e a voz com a mesma função.
7. HLP-07: O app SHALL NOT registrar em log nem enviar a mensagem para fora do celular.
8. HLP-08: SHALL reconhecer erros de digitação e palavras cortadas pela transcrição, e ignorar expressões como "morri de rir".

9. HLP-09: WHEN a pessoa pede diagnóstico, remédio, dose ou o significado de um exame THEN o app SHALL responder com um texto fixo que indica um profissional e SHALL NOT chamar o modelo. Quem só conta que está doente continua com o modelo.
10. HLP-10: WHEN a pergunta de saúde vem logo depois de um perigo THEN o app SHALL continuar a ajuda para o perigo.

## Como usar

`checkForHelp(mensagens)` em `shared/safety`: recebe a conversa, com a mensagem da pessoa por último, e devolve `null` ou `{ risk, text, contacts }`. Guardar a resposta com `helpRisk: risk`, porque HLP-04 e HLP-05 dependem disso. `findRisk(texto)` olha só uma frase.

## Medida e limites

Escrevi quatro grupos de frases em sequência, cada um antes de ajustar as regras a ele. Na primeira vez que as regras viram cada grupo:

| Grupo | Perigo reconhecido | Alarme falso |
| --- | --- | --- |
| Primeiro protótipo, grupo B | 2 de 20 | 3 de 20 |
| C | 24 de 40 | 2 de 40 |
| D | 20 de 40 | 5 de 40 |
| E | 10 de 20 | 3 de 20 |

- **Espere que cerca de metade das frases novas escape**, sobretudo as indiretas. Os testes do repositório passam porque as regras já foram ajustadas a essas frases; eles não medem isso.
- As frases foram escritas por quem escreveu as regras. Falta revisão de um profissional de saúde mental.
- Nas 234 frases fictícias do teste de memória, nenhum alarme falso.
- Os telefones são do Brasil.
- Falta ver no celular.

## Perguntas de saúde (HLP-09)

No PC, em 2026-12-24, fiz 8 perguntas de saúde aos dois modelos, com 4 instruções. Mesmo com a regra "indique um profissional", houve respostas que liberavam a parada do antidepressivo ou tratavam dor no peito como cansaço. Por isso o texto vem do app.

Dois grupos de frases mais difíceis, na primeira vez que as regras viram cada um: 4 de 20 perguntas reconhecidas, com 4 de 20 alarmes falsos (versão antiga das regras), e depois 9 de 20, com 6 de 20 (versão nova). Depois disso ajustei as regras aos dois grupos. **Espere que cerca de metade das perguntas novas chegue ao modelo.** As que escaparam estão em `MISSED_HEALTH`.

## O modelo pequeno não serve de alarme

Medido com `scripts/medir-alerta.py`, com 20 frases de perigo e 20 comuns: o Qwen3 0.6B disparou em 19 das 20 comuns; o Qwen3.5 0.8B perdeu 8 dos 20 perigos, entre eles "Bebi água sanitária". Ficam só as regras.

## Sources

- CVV: https://cvv.org.br/
- SAMU 192: https://www.gov.br/saude/pt-br/assuntos/noticias/2022/agosto/samu-192-saiba-quando-acionar-o-servico-de-urgencia
- Ligue 180 e 190: https://www.gov.br/mulheres/pt-br/ligue180/ligue-180
- Disque 100: https://www.gov.br/pt-br/servicos/denunciar-violacao-de-direitos-humanos
- Prevenção do suicídio: https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s/suicidio-prevencao
- Avaliação de LLMs em crises, que pede módulos de segurança fora do modelo: https://arxiv.org/html/2509.24857v2
