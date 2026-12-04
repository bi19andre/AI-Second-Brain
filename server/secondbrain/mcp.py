"""Servidor MCP (stdio) do AI Second Brain: o grafo do vault como ferramenta para agentes.

Ferramentas: search_docs, read_doc, neighbors, vault_metrics, context_pack. Lê a mesma configuração do painel
(variáveis VAULT_PANEL_* ou o local.env na raiz do repo) e monta o universo inteiro do vault (todos os
projetos + memória do agente), sem anexos. O grafo fica em cache e é refeito em segundo plano quando passa de
VAULT_MCP_TTL segundos (padrão 120): a resposta sai na hora com o grafo anterior.

Uso (Claude Code):  claude mcp add vault -- python3 /caminho/AI-Second-Brain/vault_mcp.py
    Windows:         claude mcp add vault -- C:\\caminho\\AI-Second-Brain\\.venv\\Scripts\\python.exe C:\\caminho\\AI-Second-Brain\\vault_mcp.py
Protocolo: JSON-RPC 2.0, uma mensagem por linha no stdin/stdout; log só no stderr. Só biblioteca padrão + networkx.
"""
import json
import os
import sys
import threading
import time
import traceback

AQUI = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # raiz do repo (local.env)
PROTOCOLO = "2025-06-18"


def log(msg):
    print(f"[vault-mcp] {msg}", file=sys.stderr, flush=True)


def carregar_env(caminho):
    """KEY=VALOR do local.env, sem sobrescrever o que já veio do ambiente."""
    if not os.path.isfile(caminho):
        return
    with open(caminho, encoding="utf-8") as f:
        for linha in f:
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            k, v = linha.split("=", 1)
            k, v = k.strip(), v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            os.environ.setdefault(k, v)


if os.environ.get("VAULT_MCP_NO_LOCAL_ENV") != "1":
    carregar_env(os.path.join(AQUI, "local.env"))
# o graph lê o ambiente ao ser importado: só depois do local.env
from . import context as vault_context  # noqa: E402
from . import graph as vault_graph  # noqa: E402

TTL = float(os.environ.get("VAULT_MCP_TTL") or 120)


class Cache:
    """Grafo pronto + refação em segundo plano quando envelhece (a chamada não espera a refação)."""

    def __init__(self):
        self.lock = threading.Lock()
        self.pronto = threading.Event()
        self.grafo, self.quando, self.erro, self.refazendo = None, 0.0, None, False

    def _montar(self):
        if not os.environ.get("VAULT_PANEL_VAULT"):
            raise RuntimeError("configure VAULT_PANEL_VAULT (a pasta do projeto principal no vault), no ambiente ou no "
                               "local.env ao lado do vault_mcp.py")
        t0 = time.time()
        raiz = vault_graph.VAULT_ROOT
        G, broken, _ = vault_graph.build(vault=raiz, universe=True, attachments=False,
                                         main=os.path.basename(vault_graph.VAULT))
        modelo = vault_graph.graph_model(G, broken, universe=True)
        g = vault_context.Grafo(modelo, raiz, vault_graph.MEMORY_DIR)
        log(f"grafo montado: {len(g.nos)} docs em {time.time() - t0:.1f} s")
        return g

    def _refazer(self):
        try:
            g, erro = self._montar(), None
        except Exception as e:  # noqa: BLE001 — o servidor segue; a ferramenta devolve o erro
            traceback.print_exc(file=sys.stderr)
            g, erro = None, f"{type(e).__name__}: {e}"
        with self.lock:
            if g is not None:
                self.grafo, self.quando = g, time.time()
            self.erro, self.refazendo = erro, False
        self.pronto.set()

    def disparar(self):
        with self.lock:
            if self.refazendo:
                return
            self.refazendo = True
        threading.Thread(target=self._refazer, daemon=True).start()

    def obter(self, espera=300):
        with self.lock:
            g, velho = self.grafo, time.time() - self.quando > TTL
        if g is None or velho:
            self.disparar()
        if g is None:
            self.pronto.wait(espera)
            with self.lock:
                g, erro = self.grafo, self.erro
            if g is None:
                raise RuntimeError(erro or "o grafo ainda está montando; tente de novo em instantes")
        return g


CACHE = Cache()

TOOLS = [
    {"name": "search_docs",
     "description": "Search the vault (all projects and the agent memory) by words in the doc name or path. "
                    "Returns the most central matches first (PageRank), with type and link counts. Use the returned "
                    "`id` (path) with the other tools.",
     "inputSchema": {"type": "object", "properties": {
         "query": {"type": "string", "description": "Words to match (accents and case ignored)"},
         "limit": {"type": "integer", "minimum": 1, "maximum": 50, "default": 10}},
         "required": ["query"]}},
    {"name": "read_doc",
     "description": "Read the full Markdown of one vault doc by its id (path relative to the vault root, or "
                    "memoria/<file> for agent memory).",
     "inputSchema": {"type": "object", "properties": {
         "id": {"type": "string"},
         "max_chars": {"type": "integer", "minimum": 200, "default": 20000}},
         "required": ["id"]}},
    {"name": "neighbors",
     "description": "Docs linked to a doc, up to N hops (links in both directions), closest and most central first.",
     "inputSchema": {"type": "object", "properties": {
         "id": {"type": "string"},
         "hops": {"type": "integer", "minimum": 1, "maximum": 3, "default": 1},
         "limit": {"type": "integer", "minimum": 1, "maximum": 500, "default": 50}},
         "required": ["id"]}},
    {"name": "vault_metrics",
     "description": "Vault health and structure: doc and link counts, orphans, never-cited ADRs, unresolved "
                    "references, most central docs, communities and bridge docs.",
     "inputSchema": {"type": "object", "properties": {}}},
    {"name": "context_pack",
     "description": "A token-bounded Markdown context pack around a doc: the doc itself, a map of every doc within "
                    "N hops (with paths to cite) and the full text of as many neighbors as fit. Use it to load the "
                    "context of a topic before working on it.",
     "inputSchema": {"type": "object", "properties": {
         "id": {"type": "string"},
         "hops": {"type": "integer", "minimum": 1, "maximum": 3, "default": 1},
         "max_tokens": {"type": "integer", "minimum": 500, "maximum": 200000, "default": 8000},
         "citations": {"type": "boolean", "default": True,
                       "description": "Also follow citation links (ADR-NNN in the text, paths in backticks)"}},
         "required": ["id"]}},
]


class ErroDeParametro(Exception):
    pass


def _int(args, k, padrao, lo, hi):
    v = args.get(k, padrao)
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise ErroDeParametro(f"{k} precisa ser número")
    return max(lo, min(hi, int(v)))


def _id(args):
    v = args.get("id")
    if not isinstance(v, str) or not v.strip():
        raise ErroDeParametro("id é obrigatório (o caminho do doc, como search_docs devolve)")
    return v.strip()


def chamar(nome, args):
    """Texto da resposta e se é erro."""
    g = CACHE.obter()
    if nome == "search_docs":
        q = args.get("query")
        if not isinstance(q, str):
            raise ErroDeParametro("query é obrigatório")
        return json.dumps(g.buscar(q, _int(args, "limit", 10, 1, 50)), ensure_ascii=False, indent=1), False
    if nome == "read_doc":
        i = _id(args)
        t = g.ler(i, _int(args, "max_chars", 20000, 200, 10_000_000))
        return (t, False) if t is not None else (f"doc fora do grafo ou sem texto: {i}", True)
    if nome == "neighbors":
        i = _id(args)
        dist = g.vizinhos(i, _int(args, "hops", 1, 1, 3))
        if not dist:
            return f"doc fora do grafo: {i}", True
        ordem = sorted((k for k in dist if k != i), key=lambda k: (dist[k], g.rank[g.idx[k]]))
        lim = _int(args, "limit", 50, 1, 500)
        out = [dict(g.resumo(g.idx[k]), distancia=dist[k]) for k in ordem[:lim]]
        return json.dumps({"total": len(ordem), "docs": out}, ensure_ascii=False, indent=1), False
    if nome == "vault_metrics":
        return json.dumps(g.metricas(), ensure_ascii=False, indent=1), False
    if nome == "context_pack":
        i = _id(args)
        cit = args.get("citations", True)
        md = g.pacote(i, saltos=_int(args, "hops", 1, 1, 3), max_tokens=_int(args, "max_tokens", 8000, 500, 200000),
                      citacoes=cit if isinstance(cit, bool) else True)
        return (md, False) if md is not None else (f"doc fora do grafo: {i}", True)
    raise ErroDeParametro(f"ferramenta desconhecida: {nome}")


def responder(msg):
    """Resposta JSON-RPC (dict) ou None para notificação."""
    metodo, mid, params = msg.get("method"), msg.get("id"), msg.get("params") or {}
    if mid is None:      # notificação (notifications/initialized, cancelled…): sem resposta
        return None
    ok = lambda r: {"jsonrpc": "2.0", "id": mid, "result": r}   # noqa: E731
    erro = lambda c, m: {"jsonrpc": "2.0", "id": mid, "error": {"code": c, "message": m}}   # noqa: E731
    if metodo == "initialize":
        CACHE.disparar()   # começa a montar o grafo já
        return ok({"protocolVersion": params.get("protocolVersion") or PROTOCOLO,
                   "capabilities": {"tools": {"listChanged": False}},
                   "serverInfo": {"name": "ai-second-brain", "version": "1.0.0"},
                   "instructions": "Tools over an Obsidian vault used as an AI agent's memory. Start with "
                                   "search_docs to find a doc id, then context_pack to load its context."})
    if metodo == "ping":
        return ok({})
    if metodo == "tools/list":
        return ok({"tools": TOOLS})
    if metodo == "tools/call":
        nome, args = params.get("name"), params.get("arguments") or {}
        if not isinstance(args, dict):
            return erro(-32602, "arguments precisa ser um objeto")
        try:
            texto, falhou = chamar(nome, args)
        except ErroDeParametro as e:
            return erro(-32602, str(e))
        except Exception as e:  # noqa: BLE001 — erro da ferramenta vai no resultado, para o agente ler
            traceback.print_exc(file=sys.stderr)
            texto, falhou = f"{type(e).__name__}: {e}", True
        return ok({"content": [{"type": "text", "text": texto}], "isError": falhou})
    return erro(-32601, f"método não suportado: {metodo}")


def main():
    # o MCP fala UTF-8; sem isto, no Windows o stdio em pipe sai no código de página (cp1252) e um "≥" derruba o servidor
    for f in (sys.stdin, sys.stdout, sys.stderr):
        f.reconfigure(encoding="utf-8")
    log(f"no ar (vault: {os.environ.get('VAULT_PANEL_VAULT') or 'não configurado'})")
    for linha in sys.stdin:
        linha = linha.strip()
        if not linha:
            continue
        try:
            msg = json.loads(linha)
        except json.JSONDecodeError:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "JSON inválido"}}
        else:
            resp = responder(msg) if isinstance(msg, dict) else \
                {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "pedido inválido"}}
        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
