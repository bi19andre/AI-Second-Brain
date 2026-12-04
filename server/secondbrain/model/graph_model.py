"""Modelo do grafo (/graph.json): projeto principal e universo (o vault inteiro)."""
from __future__ import annotations

import os
import time
import traceback
from datetime import datetime

from .. import config
from ..config import TZ
from ..obsidian import obsidian_path


# ───────────────────────── grafo (secondbrain.graph + networkx) ─────────────────────────

def build_graph_model(vault=None):
    """(modelo|None, estado, mensagem). networkx só é importado aqui: sem ele a aba Grafo mostra um aviso."""
    t0 = time.time()
    try:
        from .. import graph as vault_graph
    except ImportError as e:
        return None, "indisponivel", (f"networkx não está disponível no python3 ({e}). "
                                      "Instale com: pip install networkx")
    G, broken, _adr = vault_graph.build(vault=vault or config.VAULT)
    m = vault_graph.graph_model(G, broken)
    m.update({"gerado_em": datetime.now(TZ).isoformat(timespec="seconds"), "tempo_s": round(time.time() - t0, 2),
              "vault": vault or config.VAULT, "memoria_dir": vault_graph.MEMORY_DIR})
    m["universo"] = build_universe_model(vault_graph, vault)
    return m, "pronto", None


def build_universe_model(vault_graph, vault=None):
    """Universo (página única /foco): o vault do Obsidian inteiro — todos os projetos —, com os grupos de cor do
    grafo nativo e a área por caminho. Com --vault numa cópia, a raiz é a pasta-mãe da cópia. Falha não derruba
    o grafo do projeto principal: a aba cai para ele."""
    try:
        t0 = time.time()
        raiz = os.path.dirname(vault or config.VAULT)
        G, broken, _adr = vault_graph.build(vault=raiz, universe=True, attachments=True, main=os.path.basename(vault or config.VAULT))
        grupos = vault_graph.obsidian_groups(os.path.join(raiz, ".obsidian", "graph.json"))
        um = vault_graph.graph_model(G, broken, universe=True, groups=grupos)
        um.update({"universo": True, "grupos": grupos, "raiz": raiz, "obsidian_raiz": obsidian_path(raiz),
                   "projetos": sorted({n["projeto"] for n in um["nos"]}), "memoria_dir": vault_graph.MEMORY_DIR,
                   "tempo_s": round(time.time() - t0, 2)})
        return um
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        return None


def build_graph_safe(vault=None):
    try:
        return build_graph_model(vault)
    except Exception as e:  # noqa: BLE001 — o painel segue sem o grafo
        traceback.print_exc()
        return None, "erro", f"{type(e).__name__}: {e}"
