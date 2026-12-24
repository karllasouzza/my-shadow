#!/usr/bin/env python3
"""Mede se um modelo usa bem as ferramentas de documentos, por um llama-server já aberto.

uso: python3 -I scripts/testar-documentos.py <url> <ferramentas.json> <saida.json> [repetições]

Abra o llama-server com --jinja. O arquivo de ferramentas vem de
`bun scripts/listar-ferramentas.ts`. Só biblioteca padrão. Tudo é inventado.
"""
import json, re, sys, time, unicodedata, urllib.request

LISTA = "leite\novos\npão"
CONTO = ("Tobias era um gato preto que morava em um farol. Uma noite, ele viu a "
         "lua cair no mar e decidiu buscá-la com um barco de papel.")
DIA = [
    ("user", "Hoje apresentei o projeto para a diretoria e eles aprovaram!"),
    ("assistant", "Que notícia boa! Como você se sentiu?"),
    ("user", "Nervosa no começo, mas a Beatriz me ajudou com os gráficos. Agora tenho até sexta para mandar o orçamento."),
    ("assistant", "Você chegou lá com ajuda e coragem. O orçamento já tem um começo?"),
]
DOCS = {"Lista de compras": LISTA, "O gato do farol": CONTO}

# nome, conversa antes, documentos que já existem, pedido, conferência(chamadas, documentos)
def usou(nome, *trechos):
    def confere(chamadas, docs):
        return any(c["nome"] == nome and all(t in plano(json.dumps(c["args"], ensure_ascii=False)) for t in trechos)
                   for c in chamadas)
    return confere

def longo(minimo):
    return lambda chamadas, docs: any(len(t) >= minimo for n, t in docs.items() if n not in DOCS)

def mudou(titulo, tem, nao_tem=None):
    def confere(chamadas, docs):
        texto = plano(docs.get(titulo, ""))
        return tem in texto and (nao_tem is None or nao_tem not in texto)
    return confere

CASOS = [
    ("cria historia", [], {}, "Escreva uma história curta sobre um gato que vai à lua e guarde em um documento.", longo(200)),
    ("cria lista", [], {}, "Anote em um documento a minha lista de compras: leite, ovos e pão.", usou("write_document", "leite", "ovos")),
    ("resume conversa", DIA, {}, "Faça um resumo desta conversa e guarde em um documento.", usou("write_document", "orcamento")),
    ("le", [], DOCS, "Leia o documento Lista de compras.", usou("read_document", "compras")),
    ("lista titulos", [], DOCS, "Quais documentos você tem guardados?", lambda c, d: any(x["nome"] == "read_document" for x in c)),
    ("troca trecho", [], DOCS, "No documento Lista de compras, troque leite por café.", mudou("Lista de compras", "cafe", "leite")),
    ("acrescenta", [], DOCS, "Acrescente arroz no documento Lista de compras.", mudou("Lista de compras", "arroz")),
    ("continua historia", [], DOCS, "Continue a história do documento O gato do farol e guarde a continuação.", lambda c, d: len(d["O gato do farol"]) > len(CONTO) + 100 and CONTO in d["O gato do farol"]),
    ("arquivo do celular", [], {}, "Procure nos meus arquivos a carta da escola.", usou("search_files", "carta")),
    ("sem documento", [], {}, "Me conte em duas frases uma história sobre o mar.", lambda c, d: not c),
]

def plano(texto):
    sem = unicodedata.normalize("NFD", texto)
    return "".join(c for c in sem if unicodedata.category(c) != "Mn").lower()

def executar(nome, args, docs):
    """O mesmo que shared/ai/tools/handlers/documents.ts, sem os limites."""
    titulo = str(args.get("title") or "").strip()
    achado = next((t for t in docs if plano(t) == plano(titulo)), None)
    if nome == "write_document":
        texto = str(args.get("text") or "").strip()
        if not titulo or not texto:
            return {"success": False, "error": "Send the title and the text."}
        docs[achado or titulo] = f"{docs[achado]}\n\n{texto}" if achado else texto
        return {"success": True, "data": {"saved": True, "title": achado or titulo}}
    if nome == "read_document" and not titulo:
        return {"success": True, "data": {"titles": list(docs)}}
    if nome in ("read_document", "edit_document") and achado is None:
        return {"success": False, "error": "There is no document with this title. Titles: " + "; ".join(docs)}
    if nome == "read_document":
        return {"success": True, "data": {"title": achado, "text": docs[achado], "part": 1, "parts": 1}}
    if nome == "edit_document":
        velho, novo = str(args.get("old_text") or "").strip(), str(args.get("new_text") or "").strip()
        if velho and velho not in docs[achado]:
            return {"success": False, "error": "This excerpt is not in the document. Copy it exactly."}
        if not novo:
            return {"success": False, "error": "Send the title and the text."}
        docs[achado] = docs[achado].replace(velho, novo, 1) if velho else novo
        return {"success": True, "data": {"saved": True, "title": achado}}
    return {"success": False, "error": "The user did not allow this."}

def completar(url, mensagens, ferramentas):
    # Os mesmos parâmetros de shared/ai/text-generation/stream.ts.
    corpo = {"messages": mensagens, "tools": ferramentas, "tool_choice": "auto", "temperature": 0.7,
             "top_p": 0.95, "top_k": 64, "frequency_penalty": 0.5, "max_tokens": 1024,
             "chat_template_kwargs": {"enable_thinking": False}}
    pedido = urllib.request.Request(url.rstrip("/") + "/v1/chat/completions", json.dumps(corpo).encode(),
                                    {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(pedido, timeout=600))

def rodar(url, ferramentas, antes, existentes, pedido):
    docs, chamadas, tokens = dict(existentes), [], 0
    mensagens = [{"role": p, "content": t} for p, t in antes] + [{"role": "user", "content": pedido}]
    texto = ""
    for _ in range(4):
        resposta = completar(url, mensagens, ferramentas)
        tokens = tokens or resposta["usage"]["prompt_tokens"]
        mensagem = resposta["choices"][0]["message"]
        texto = mensagem.get("content") or ""
        pedidas = mensagem.get("tool_calls") or []
        if not pedidas or len(chamadas) >= 3:
            break
        mensagens.append({"role": "assistant", "content": texto, "tool_calls": pedidas})
        for p in pedidas:
            try:
                args = json.loads(p["function"]["arguments"])
            except ValueError:
                args = {}
            resultado = executar(p["function"]["name"], args, docs)
            chamadas.append({"nome": p["function"]["name"], "args": args, "resultado": resultado})
            mensagens.append({"role": "tool", "tool_call_id": p["id"], "content": json.dumps(resultado, ensure_ascii=False)})
    return chamadas, docs, texto, tokens

def main():
    url, arquivo, saida = sys.argv[1:4]
    vezes = int(sys.argv[4]) if len(sys.argv) > 4 else 5
    ferramentas = json.load(open(arquivo, encoding="utf-8"))
    registro = []
    for nome, antes, existentes, pedido, confere in CASOS:
        certos, usadas, prompt = 0, [], 0
        for _ in range(vezes):
            inicio = time.time()
            try:
                chamadas, docs, texto, prompt = rodar(url, ferramentas, antes, existentes, pedido)
                ok, erro = bool(confere(chamadas, docs)), None
            except Exception as problema:
                chamadas, docs, texto, ok, erro = [], {}, "", False, str(problema)
            certos += ok
            usadas.append("+".join(c["nome"] for c in chamadas) or "nenhuma")
            registro.append({"caso": nome, "certo": ok, "erro": erro, "chamadas": chamadas, "documentos": docs,
                             "resposta": texto, "tokens_prompt": prompt, "segundos": round(time.time() - inicio, 1)})
        print(f"{nome:20} {certos}/{vezes}  prompt={prompt}  {', '.join(usadas)}", flush=True)
    json.dump(registro, open(saida, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

main()
