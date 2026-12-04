"""Consultas ao grafo do vault e pacote de contexto para agentes.

Trabalha sobre o modelo do vault_graph.graph_model() (dict com `nos` e `arestas`), o mesmo que o painel serve,
mais a raiz dos caminhos e a pasta da memória do agente. Só biblioteca padrão.

    g = Grafo(modelo, raiz="/caminho/do/ObsidianVault", memoria_dir="~/.claude/…/memory")
    g.buscar("onboarding")                      # docs que casam, mais centrais primeiro
    g.vizinhos("Proj/02_Memory/ADR-1.md", 2)    # id → distância
    g.pacote("Proj/02_Memory/ADR-1.md", saltos=1, max_tokens=8000)   # markdown pronto para colar num agente

Segurança: só lê arquivos que são nós do grafo, e só dentro da raiz ou da pasta da memória.
"""
import math
import os
import unicodedata
from datetime import datetime

TOKENS_POR_CARACTERE = 0.25   # estimativa (~4 caracteres por token); o pacote anuncia que é aproximado


def fold(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def tokens(texto):
    return int(math.ceil(len(texto) * TOKENS_POR_CARACTERE))


def sem_frontmatter(texto):
    """Tira o bloco YAML do começo (o pacote já traz tipo e status na linha do doc)."""
    if texto.startswith("---\n"):
        fim = texto.find("\n---", 4)
        if fim >= 0:
            return texto[fim + 4:].lstrip("\n")
    return texto


class Grafo:
    def __init__(self, modelo, raiz, memoria_dir=""):
        self.nos = modelo["nos"]
        self.metricas_modelo = modelo.get("metricas", {})
        self.raiz = os.path.realpath(raiz)
        self.memoria_dir = os.path.realpath(os.path.expanduser(memoria_dir)) if memoria_dir else ""
        self.idx = {n["id"]: i for i, n in enumerate(self.nos)}
        self.saida = [[] for _ in self.nos]     # (j, explícita)
        self.entrada = [[] for _ in self.nos]
        for a, b, ex in modelo["arestas"]:
            self.saida[a].append((b, bool(ex)))
            self.entrada[b].append((a, bool(ex)))
        ordem = sorted(range(len(self.nos)), key=lambda i: -self.nos[i]["pagerank"])
        self.rank = {i: k + 1 for k, i in enumerate(ordem)}
        self.hay = [fold(n["rotulo"] + " " + n["id"]) for n in self.nos]

    # ── nós ──
    def no(self, id_):
        i = self.idx.get(id_)
        return None if i is None else self.nos[i]

    def resumo(self, i):
        n = self.nos[i]
        return {"id": n["id"], "rotulo": n["rotulo"], "tipo": n["tipo"], "citado_por": n["grau_in"],
                "aponta_para": n["grau_out"], "pagerank_rank": self.rank[i], "arquivado": n.get("arquivado", False)}

    def caminho(self, id_):
        """Arquivo do doc no disco, ou None (id fora do grafo, ou caminho que sairia da raiz/memória)."""
        if id_ not in self.idx:
            return None
        if id_.startswith("memoria/"):
            if not self.memoria_dir:
                return None
            base, p = self.memoria_dir, os.path.join(self.memoria_dir, os.path.basename(id_))
        else:
            base, p = self.raiz, os.path.join(self.raiz, id_)
        p, base = os.path.realpath(p), os.path.realpath(base)   # os dois normalizados (no Windows: barra e unidade)
        return p if (p == base or p.startswith(base + os.sep)) and os.path.isfile(p) else None

    def ler(self, id_, max_caracteres=None):
        n = self.no(id_)
        if n is None or n["tipo"] == "anexo":
            return None
        p = self.caminho(id_)
        if p is None:
            return None
        with open(p, encoding="utf-8", errors="replace") as f:
            texto = f.read()
        return texto if not max_caracteres or len(texto) <= max_caracteres else texto[:max_caracteres] + "\n…"

    # ── consultas ──
    def buscar(self, consulta, limite=10):
        palavras = [w for w in fold(consulta).split() if w]
        if not palavras:
            return []
        achados = [i for i in range(len(self.nos)) if all(w in self.hay[i] for w in palavras)]
        achados.sort(key=lambda i: self.rank[i])
        return [self.resumo(i) for i in achados[:max(1, int(limite))]]

    def vizinhos(self, id_, saltos=1, citacoes=True):
        """id → distância (0 = o próprio), em largura, pelas ligações nos dois sentidos. citacoes=False usa só as
        ligações explícitas (as que o Obsidian desenha)."""
        i0 = self.idx.get(id_)
        if i0 is None:
            return {}
        dist = {i0: 0}
        fila = [i0]
        for d in range(1, max(1, int(saltos)) + 1):
            prox = []
            for i in fila:
                for j, ex in self.saida[i] + self.entrada[i]:
                    if (citacoes or ex) and j not in dist:
                        dist[j] = d
                        prox.append(j)
            fila = prox
            if not fila:
                break
        return {self.nos[i]["id"]: d for i, d in dist.items()}

    def relacao(self, i_centro, j):
        """Como j se liga ao doc central (só para quem está a 1 salto)."""
        cita = any(b == j for b, _ in self.saida[i_centro])
        citado = any(a == j for a, _ in self.entrada[i_centro])
        return "cita e é citado" if cita and citado else "o central cita" if cita else "cita o central" if citado else ""

    def metricas(self):
        M = self.metricas_modelo
        nome = lambda x: self.nos[self.idx[x]]["rotulo"] if x in self.idx else x   # noqa: E731
        return {
            "docs": len(self.nos), "ligacoes": M.get("arestas"),
            "orfaos": len(M.get("orfaos", [])), "adrs_nunca_citados": len(M.get("adrs_nunca_citados", [])),
            "referencias_nao_resolvidas": len(M.get("nao_resolvidas", [])),
            "mais_centrais": [self.resumo(i) for i in sorted(range(len(self.nos)), key=lambda i: self.rank[i])[:10]],
            "comunidades": [{"nome": nome(c["top"][0]) if c.get("top") else "", "docs": c["n"]}
                            for c in M.get("comunidades", [])[:12]],
            "pontes": [{"id": p["id"], "rotulo": nome(p["id"]), "comunidades": p["comunidades"]}
                       for p in M.get("pontes", [])[:10]],
        }

    # ── pacote de contexto ──
    def pacote(self, id_, saltos=1, max_tokens=8000, citacoes=True, agora=None):
        """Markdown com o doc central e os relacionados até `saltos`, em ordem de proximidade e centralidade, dentro
        de `max_tokens` (estimados). Orçamento: o texto do central primeiro (até 60 %, cortado se maior); o mapa
        (uma linha por doc, dizendo se o texto veio) fica com até 25 %; o resto vai para o texto dos vizinhos,
        inteiros, enquanto couberem. Anexos entram só contados. Devolve None se o id não está no grafo."""
        i0 = self.idx.get(id_)
        if i0 is None:
            return None
        max_tokens = max(500, int(max_tokens))
        dist = {self.idx[k]: d for k, d in self.vizinhos(id_, saltos, citacoes).items()}
        ordem = sorted(dist, key=lambda i: (dist[i], self.rank[i]))
        docs = [i for i in ordem if self.nos[i]["tipo"] != "anexo"]
        n_anexos = len(ordem) - len(docs)
        centro = self.nos[i0]
        quando = (agora or datetime.now()).isoformat(timespec="seconds")
        cab = "\n".join([f"# Pacote de contexto: {centro['rotulo']}", "",
                         f"> Recorte do vault em volta de `{centro['id']}`, até {saltos} salto(s) pelas ligações"
                         f"{'' if citacoes else ' explícitas'}. Gerado em {quando} pelo AI Second Brain. Tokens "
                         "estimados (~4 caracteres por token). Cite os docs pelo caminho entre crases.", ""])
        orc = max_tokens - tokens(cab) - 60

        def bloco(i):
            n = self.nos[i]
            texto = self.ler(n["id"])
            return None if texto is None else f"### {n['rotulo']}\n`{n['id']}`\n\n{sem_frontmatter(texto).rstrip()}\n"

        def linha(i, com_texto):
            n, d = self.nos[i], dist[i]
            rel = "doc central" if d == 0 else (self.relacao(i0, i) if d == 1 else f"a {d} saltos")
            extra = " · arquivado" if n.get("arquivado") else ""
            return (f"- `{n['id']}` — {n['tipo']}, {rel}; citado por {n['grau_in']}, aponta para {n['grau_out']}, "
                    f"centralidade #{self.rank[i]}{extra} · {'texto abaixo' if com_texto else 'só no mapa'}")

        corpo, com_texto = [], set()
        b0 = bloco(i0)
        if b0 is not None:                      # 1) o central, cortado em 60 % se for maior
            teto = int(orc * 0.6)
            if tokens(b0) > teto:
                b0 = b0[:int(teto / TOKENS_POR_CARACTERE)] + "\n\n… (cortado: não coube no limite)\n"
            corpo.append((i0, b0))
            com_texto.add(i0)
            orc -= tokens(b0)
        res_mapa = min(int((max_tokens - tokens(cab)) * 0.25),
                       sum(tokens(linha(i, False)) + 1 for i in docs) + 40)
        orc -= res_mapa
        for i in docs:                          # 2) os vizinhos que couberem inteiros
            if i == i0:
                continue
            b = bloco(i)
            if b is not None and tokens(b) <= orc:
                corpo.append((i, b))
                com_texto.add(i)
                orc -= tokens(b)
        def montar():
            mapa, gasto = [], 0                 # 3) o mapa, até a reserva
            for k, i in enumerate(docs):
                ln = linha(i, i in com_texto)
                if gasto + tokens(ln) + 1 > res_mapa - 30 and i not in com_texto:
                    mapa.append(f"- … e mais {len(docs) - k} doc(s) no recorte, fora desta lista")
                    break
                mapa.append(ln)
                gasto += tokens(ln) + 1
            partes = [cab, f"## Mapa ({len(docs)} docs, {len(com_texto)} com o texto abaixo)", ""] + mapa
            if n_anexos:
                partes += ["", f"Anexos ligados: {n_anexos}."]
            partes += ["", "## Docs", ""] + [b for _, b in corpo]
            return "\n".join(partes).rstrip() + "\n"

        md = montar()
        while tokens(md) > max_tokens and len(corpo) > 1:   # a estimativa por partes errou para cima: sai o último
            i, _ = corpo.pop()
            com_texto.discard(i)
            md = montar()
        return md
