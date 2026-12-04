"""Página: o HTML compilado do web/ (static/panel.html) com a carga JSON embutida."""
from __future__ import annotations

import json
import os

from .config import LANCADOR, PKG
from .vaultio import write_file_atomic


def _u8(s):
    """UTF-8 que nunca levanta: nome de arquivo com byte inválido (surrogate do os.listdir) vira "?" em vez
    de derrubar a publicação (UnicodeEncodeError travava o status e o grafo)."""
    return s.encode("utf-8", "replace")


def embed_json(model):
    return escape_embed(json.dumps(model, ensure_ascii=False, separators=(",", ":")))


def escape_embed(s):
    """JSON pronto para dentro de <script type="application/json">: sem "<", ">", "&" nem U+2028/2029 crus."""
    return s.replace("&", "\\u0026").replace("<", "\\u003c").replace(">", "\\u003e") \
        .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def boot_json(status_embed, graph_embed, meta):
    """Carga embutida na página: {modo, grafo_estado, …, "status": modelo, "grafo": modelo|null}.
    status_embed/graph_embed já passaram por embed_json (ou são "null")."""
    head = embed_json(meta)
    return head[:-1] + ',"status":' + status_embed + ',"grafo":' + graph_embed + "}"


PANEL_HTML = os.path.join(PKG, "static", "panel.html")   # front compilado (web/, npm run build), versionado no git


_panel_cache = {"sig": None, "html": None}


def html_template():
    """HTML do painel com o lançador da plataforma nas dicas; relido quando o arquivo muda (novo build com o
    servidor de pé)."""
    try:
        st = os.stat(PANEL_HTML)
    except OSError as e:
        raise RuntimeError(f"{PANEL_HTML} não existe: rode 'cd web && npm install && npm run build'") from e
    sig = (st.st_mtime_ns, st.st_size)
    if _panel_cache["sig"] != sig:
        with open(PANEL_HTML, encoding="utf-8") as f:
            _panel_cache["html"] = f.read().replace("./vault-panel.sh", LANCADOR)
        _panel_cache["sig"] = sig
    return _panel_cache["html"]


def render_page(status_embed, graph_embed, meta):
    return html_template().replace("__DATA__", boot_json(status_embed, graph_embed, meta), 1)


def write_html(model, path, graph=None, grafo_estado=None, grafo_msg=None):
    """Retrato estático (abre por file://, sem servidor): status e grafo embutidos."""
    meta = {"modo": "retrato", "grafo_estado": grafo_estado or ("pronto" if graph else "ausente"),
            "grafo_msg": grafo_msg}
    return write_file_atomic(path, render_page(embed_json(model), embed_json(graph) if graph else "null", meta))
