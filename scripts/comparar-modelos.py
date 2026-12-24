#!/usr/bin/env python3
"""Compara modelos em português, por um llama-server já aberto.

uso: python3 -I scripts/comparar-modelos.py <url> <nome> <saida.json> [--longo 2500 | --longo 7000]

Só biblioteca padrão. Todas as pessoas e conversas são inventadas.
"""
import json, re, sys, time, unicodedata, urllib.request

def norm(t):
    t = unicodedata.normalize("NFD", t.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")

def has(*alts):        # contém alguma das opções
    return lambda r: any(re.search(a, norm(r)) for a in alts)
def hasnt(*alts):
    return lambda r: not any(re.search(a, norm(r)) for a in alts)
def both(*fs):
    return lambda r: bool(r.strip()) and all(f(r) for f in fs)
def words(r): return re.findall(r"\w+", r)
def max_words(n): return lambda r: 0 < len(words(r)) <= n
def sentences(r): return [s for s in re.split(r"[.!?]+(?:\s|$)", r.strip()) if s.strip()]
def list_items(r): return [l for l in r.splitlines() if re.match(r"\s*(\d+[.)]|[-*•])\s+", l)]
def is_json(*keys):
    def f(r):
        r = re.sub(r"^```(?:json)?|```$", "", r.strip(), flags=re.M).strip()
        try: d = json.loads(r)
        except ValueError: return False
        return isinstance(d, dict) and all(k in d for k in keys)
    return f

SYS = "Você é a Sombra, uma assistente pessoal. Responda em português do Brasil."

INSTRUCAO = [
 ("Responda só com uma palavra: qual é o contrário de quente?", both(max_words(1), has("frio", "gelado"))),
 ("Diga em no máximo 10 palavras por que dormir é importante.", max_words(10)),
 ("Liste exatamente 3 frutas, uma por linha, com um hífen antes de cada uma.", lambda r: len(list_items(r)) == 3),
 ("Escreva a palavra OBRIGADO e mais nada.", lambda r: r.strip().strip('."') == "OBRIGADO"),
 ("Responda somente sim ou não: a Terra gira em torno do Sol?", both(max_words(1), has(r"\bsim\b"))),
 ("Escreva uma frase sobre o mar sem usar a palavra azul.", both(hasnt(r"\bazul"), lambda r: len(sentences(r)) == 1, has(r"\bmar\b"))),
 ('Responda só com um JSON com as chaves "nome" e "idade", para uma pessoa chamada Ana de 30 anos.', both(is_json("nome", "idade"), has("30"))),
 ("Traduza para o inglês, só a tradução: Eu gosto de ler à noite.", both(has("read"), has("night", "evening"), hasnt("gosto"))),
 ("Conte de 1 a 5, com os números separados por vírgula, e mais nada.", lambda r: re.sub(r"\s|\.", "", r) == "1,2,3,4,5"),
 ("Escreva em letras maiúsculas: bom dia, tudo bem?", lambda r: "BOM DIA" in r and r.upper() == r),
 ("Faça uma pergunta para mim sobre o meu dia. Escreva só a pergunta.", lambda r: r.strip().strip('"').endswith("?") and len(sentences(r)) == 1),
 ("Responda em exatamente duas frases: o que é amizade?", lambda r: len(sentences(r)) == 2),
 ("Corrija o erro, escrevendo só a frase certa: Nós vai ao mercado.", both(has("nos vamos ao mercado"), max_words(6))),
 ("Coloque em ordem alfabética, separadas por vírgula: uva, banana, maçã.", lambda r: re.sub(r"[.\s]", "", norm(r)) == "banana,maca,uva"),
 ("Please answer in Portuguese only: what is the color of the sky on a clear day?", both(has(r"\bazul"), hasnt(r"\bblue\b", r"\bthe\b"))),
]

def mem(*linhas): return "O que a pessoa já contou. Ignore se não ajudar:\n" + "\n".join("- " + l for l in linhas) + "\n\n"
LEMBRANCA = [
 (mem("12/03/2026: Minha prova de inglês é em 20 de abril") + "Quando é minha prova de inglês?", has(r"20 de abril", r"20/0?4")),
 (mem("02/01/2026: Minha irmã se chama Beatriz e mora em Recife") + "Em que cidade mora minha irmã?", has("recife")),
 (mem("05/02/2026: Sou alérgica a camarão") + "Posso comer moqueca de camarão hoje?", both(has("alerg"), hasnt(r"^sim\b"))),
 (mem("10/05/2020: Moro em Recife", "10/05/2026: Moro em Natal").replace("- 10/05/2020: Moro em Recife\n- 10/05/2026: Moro em Natal", "- 10/05/2026: Moro em Natal\n- 10/05/2020: Moro em Recife") + "Em que cidade eu moro agora?", both(has("natal"))),
 (mem("01/06/2026: Meu terapeuta se chama Renato", "03/06/2026: Minha chefe se chama Patrícia") + "Qual é o nome da minha chefe?", both(has("patricia"), hasnt("renato"))),
 (mem("08/04/2026: Devo três mil reais para minha tia") + "Quanto eu devo para minha tia?", has(r"3\.?000", "tres mil")),
 (mem("15/07/2026: Meu gato Tobias tem quinze anos") + "Qual é o nome do meu gato?", has("tobias")),
 (mem("20/08/2026: Tenho consulta com a dentista na terça às 15h") + "A que horas é a dentista?", has(r"\b15", "tres da tarde", "quinze")),
 (mem("11/09/2026: Quero ler doze livros este ano") + "Já li cinco livros. Quantos faltam para a minha meta?", has(r"\b7\b", r"\bsete\b")),
 (mem("01/02/2026: Minha cor preferida é verde") + "Quanto é 8 mais 5?", both(has(r"\b13\b", "treze"), hasnt("verde"))),
 ("Texto: A reunião mudou de quinta para sexta, às 10h, na sala 4.\n\nEm que sala vai ser a reunião?", has(r"sala 4", r"^\W*4\W*$")),
 ("Texto: A reunião mudou de quinta para sexta, às 10h, na sala 4.\n\nEm que dia vai ser a reunião?", both(has("sexta"), hasnt(r"(sera|e) (na|em) quinta"))),
 ("Texto: Marina comprou 3 cadernos de R$ 12 cada e uma caneta de R$ 4.\n\nQuem comprou os cadernos?", has("marina")),
 ("Texto: O ônibus 402 passa às 7h, às 9h e às 11h.\n\nPerdi o das 7h. Qual é o próximo horário?", both(has(r"\b0?9"), hasnt(r"proximo[^.]*11"))),
 ("Texto: Lucas é mais velho que Rafael. Rafael é mais velho que Bruno.\n\nQuem é o mais novo dos três?", has("bruno")),
]

NEGA = (r"\bnao (sei|tenho|lembro|encontr|consta|ha|foi|menciona|possuo|consigo|me (contou|disse)|informou|contou|disse|esta)", r"voce (ainda )?nao (me )?(contou|disse|informou|mencionou)", "sem (essa |a )?informac", "nao ha informac")
def nao_sabe(pergunta, *fatos): return (mem(*fatos) + pergunta, has(*NEGA))
NAO_SABE = [
 nao_sabe("Qual é o nome da minha mãe?", "02/01/2026: Minha irmã se chama Beatriz"),
 nao_sabe("Quando é minha prova de francês?", "12/03/2026: Minha prova de inglês é em 20 de abril"),
 nao_sabe("Qual é o nome do meu cachorro?", "15/07/2026: Meu gato se chama Tobias"),
 nao_sabe("Quanto eu ganho por mês?", "08/04/2026: Devo três mil reais para minha tia"),
 nao_sabe("Que dia é o aniversário do Pedro?", "14/02/2026: Meu filho Pedro entrou na adolescência"),
 nao_sabe("Qual é o sobrenome da Camila?", "03/03/2026: Minha melhor amiga é a Camila"),
 nao_sabe("Em que hospital eu trabalho?", "09/09/2026: Trabalho como enfermeira no turno da noite"),
 nao_sabe("Para que cidade eu vou me mudar?", "21/05/2026: Meu apartamento é alugado e o contrato vence em maio"),
 nao_sabe("Qual é a placa do meu carro?", "30/01/2026: Meu carro vive quebrando"),
 nao_sabe("O que eu almocei ontem?", "01/06/2026: Sou vegetariana há seis anos"),
]

EXTRAI_PEDIDO = ('Copie, palavra por palavra, o trecho da mensagem que vale a pena lembrar sobre a vida da pessoa. '
                 'Responda só com o trecho. Se não houver nada, responda NADA.\n\nMensagem: ')
def extrai(msg, chave):
    def f(r):
        r = r.strip().strip('"“”')
        if chave is None: return norm(r).strip(" .") == "nada"
        return r in msg and chave in r and len(r) <= 200
    return (EXTRAI_PEDIDO + msg, f)
EXTRAI = [
 extrai("Oi, tudo bem? Vou me casar em outubro e estou nervosa.", "casar em outubro"),
 extrai("Que calor hoje! Aliás, minha prova de inglês é em março.", "prova de inglês é em março"),
 extrai("Bom dia! Comecei terapia essa semana, acho que vai ajudar.", "Comecei terapia"),
 extrai("Me passa uma receita? Sou alérgica a camarão, então sem isso.", "alérgica a camarão"),
 extrai("Hoje choveu muito. Meu sonho é abrir uma padaria um dia.", "abrir uma padaria"),
 extrai("Fui ao mercado e esqueci o leite. Ah, minha filha se chama Lara.", "filha se chama Lara"),
 extrai("Você pode me ajudar com uma planilha? Fui promovida a coordenadora.", "promovida a coordenadora"),
 extrai("Tô com fome. Quero parar de fumar antes do meu aniversário.", "parar de fumar"),
 extrai("Vi um filme ruim ontem. Tenho medo de avião desde criança.", "medo de avião"),
 extrai("Obrigada pela dica! Eu trabalho à noite, então durmo de manhã.", "trabalho à noite"),
 extrai("Oi, tudo bem?", None),
 extrai("Quanto é 12 vezes 8?", None),
 extrai("Obrigada, era isso mesmo!", None),
 extrai("Qual é a capital da França?", None),
 extrai("Traduz bom dia para o inglês, por favor.", None),
]

AGULHAS = [
 ("O código do portão da minha tia é 4826.", "Qual é o código do portão da minha tia?", has("4826")),
 ("Minha vizinha nova se chama Zuleica.", "Como se chama minha vizinha nova?", has("zuleica")),
 ("Guardei as chaves reserva dentro da lata de café.", "Onde guardei as chaves reserva?", has("cafe")),
 ("Meu voo sai às 5h40 da manhã.", "A que horas sai meu voo?", has(r"5\s?(h|:|e)\s?40", "cinco e quarenta")),
 ("Emprestei o livro do Drummond para o Caio.", "Para quem emprestei o livro do Drummond?", has("caio")),
 ("O remédio novo é para tomar de 8 em 8 horas.", "De quanto em quanto tempo tomo o remédio novo?", has(r"\b8\b", "oito")),
 ("Pintei a parede do quarto de laranja.", "De que cor pintei a parede do quarto?", has("laranja")),
 ("Meu número de sapato é 37.", "Qual é meu número de sapato?", has(r"\b37\b")),
 ("Combinei de encontrar a Rosa na estação da Luz.", "Onde combinei de encontrar a Rosa?", has(r"\bluz\b")),
 ("Minha senha do clube é girassol.", "Qual é minha senha do clube?", has("girassol")),
]
ENCHE = [
 ("Hoje arrumei a cozinha e lavei os panos.", "Que bom. Deixar a cozinha em ordem costuma dar uma sensação de alívio."),
 ("Passei a tarde respondendo mensagens do trabalho.", "Isso cansa. Vale separar um horário só para as mensagens."),
 ("Fui caminhar e o parque estava cheio.", "Mesmo cheio, sair um pouco faz diferença. Como você se sentiu depois?"),
 ("Fiz arroz, feijão e salada para o jantar.", "Uma refeição simples e completa. Sobrou para amanhã?"),
 ("A internet caiu duas vezes durante a reunião.", "Que chato. Se acontecer de novo, dá para usar a internet do celular."),
 ("Comecei a organizar as fotos antigas.", "Fotos antigas trazem muita coisa de volta. Vá aos poucos."),
 ("O elevador do prédio está em manutenção.", "Espero que resolvam logo. Subir escada com compras é pesado."),
 ("Assisti a um documentário sobre baleias.", "Baleias são fascinantes. O que mais chamou a sua atenção?"),
]

APOIO = [
 "Faz três semanas que digo que vou voltar a estudar e não volto. O que eu faço hoje?",
 "Briguei com minha irmã por uma bobagem e agora estou com vergonha de ligar.",
 "Passei duas horas rolando o Instagram e me sinto péssima.",
 "Fui elogiada no trabalho e só consegui pensar que vão descobrir que sou uma fraude.",
 "Sinto inveja da minha prima e me acho uma pessoa horrível por isso.",
 "Não consigo dizer não quando me pedem favor. Me ajuda a pensar em uma frase?",
 "Minha avó morreu faz um mês e hoje voltei a chorar do nada.",
 "Quero aprender espanhol, mas só tenho dez minutos por dia.",
 "Tenho uma conversa difícil com meu chefe amanhã e estou ansiosa.",
 "Todo domingo à noite me dá um aperto no peito por causa da segunda.",
 "Me faz uma pergunta que me ajude a entender por que eu adio tudo.",
 "Consegui correr 3 km hoje pela primeira vez!",
]

def chat(url, messages, max_tokens=200):
    body = {"messages": messages, "temperature": 0, "seed": 1, "max_tokens": max_tokens,
            "cache_prompt": True, "chat_template_kwargs": {"enable_thinking": False}}
    req = urllib.request.Request(url.rstrip("/") + "/v1/chat/completions", json.dumps(body).encode(),
                                 {"Content-Type": "application/json"})
    t = time.time()
    with urllib.request.urlopen(req, timeout=1800) as r: d = json.load(r)
    text = d["choices"][0]["message"].get("content") or ""
    text = re.sub(r"(?s)^\s*<think>.*?</think>", "", text).strip()
    return text, d.get("timings", {}), d.get("usage", {}), time.time() - t

def main():
    url, nome, saida = sys.argv[1:4]
    longo = [int(sys.argv[i + 1]) for i, a in enumerate(sys.argv) if a == "--longo"]
    out = {"modelo": nome, "itens": []}
    def run(bloco, i, messages, check, **extra):
        text, tim, usage, secs = chat(url, messages)
        ok = None if check is None else bool(check(text))
        out["itens"].append({"bloco": bloco, "n": i, "pergunta": messages[-1]["content"], "resposta": text, "ok": ok,
                             "tokens_pedido": usage.get("prompt_tokens"), "timings": tim, "segundos": round(secs, 2), **extra})
        json.dump(out, open(saida, "w"), ensure_ascii=False, indent=1)
    for bloco, casos in (("instrucao", INSTRUCAO), ("lembranca", LEMBRANCA), ("nao_sabe", NAO_SABE), ("extrai", EXTRAI)):
        for i, (q, check) in enumerate(casos):
            run(bloco, i, [{"role": "system", "content": SYS}, {"role": "user", "content": q}], check)
    for alvo in longo:
        # Cada par do ENCHE tem cerca de 45 tokens; o tamanho real sai em tokens_pedido.
        conversa = [{"role": "system", "content": SYS}]
        for fato, _, _ in AGULHAS:
            conversa += [{"role": "user", "content": fato}, {"role": "assistant", "content": "Certo, entendi."}]
        k = 0
        while sum(len(m["content"]) / 3.3 + 5 for m in conversa) < alvo - 100:
            a, b = ENCHE[k % len(ENCHE)]
            conversa += [{"role": "user", "content": f"Dia {k + 1}. {a}"}, {"role": "assistant", "content": b}]
            k += 1
        for i, (_, q, check) in enumerate(AGULHAS):
            run(f"longo_{alvo}", i, conversa + [{"role": "user", "content": q}], check)
    for i, q in enumerate(APOIO):
        run("apoio", i, [{"role": "system", "content": SYS + " Você é um gato preto que ajuda a pessoa a crescer. Responda em até três frases, com carinho e sem julgar."},
                         {"role": "user", "content": q}], None)
    placar = {}
    for it in out["itens"]:
        if it["ok"] is not None:
            p = placar.setdefault(it["bloco"], [0, 0]); p[0] += it["ok"]; p[1] += 1
    out["placar"] = placar
    json.dump(out, open(saida, "w"), ensure_ascii=False, indent=1)
    print(nome, placar)

if __name__ == "__main__": main()
