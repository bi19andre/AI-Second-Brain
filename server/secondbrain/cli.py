"""AI Second Brain — painel de um vault do Obsidian usado como memória de agente: specs, ADRs, anotações e grafo.

Uso:
    python3 vault_status.py                  # gera <projeto>/_status.html no vault (retrato, com a aba Grafo)
    python3 vault_status.py --no-graph       # retrato sem o grafo (modo rápido, sem networkx)
    python3 vault_status.py --html PATH      # destino alternativo do HTML
    python3 vault_status.py --json PATH      # exporta também o modelo de dados (verificadores)
    python3 vault_status.py --no-history     # pula o histórico git (modo rápido)
    python3 vault_status.py serve [--port 8765]   # painel AO VIVO em http://localhost:8765 (só 127.0.0.1)
    --vault PATH                             # outro vault (qualquer modo); o histórico git segue o do real

Lançador do modo ao vivo: ./vault-panel.sh (Linux, Mac, WSL) ou vault-panel.ps1 (Windows),
    start|stop|status|restart|open|ensure — os dois leem o local.env

Só biblioteca padrão (git via subprocess); o grafo usa o vault_graph.py (networkx), importado só no
caminho do grafo — sem networkx a aba Grafo mostra um aviso. Nada no vault é alterado além do HTML gerado.

Modo ao vivo (serve): servidor stdlib em 127.0.0.1 com "/" (página única: grafo + specs; "/foco" é alias),
"/completo" (painel completo), "/data.json", "/graph.json",
"/events" (Server-Sent Events) e "/healthz". Um observador faz POLLING (igual em todo sistema; no WSL é
obrigatório: o Obsidian grava pelo Windows em /mnt/c e o WSL não recebe inotify dali): conjunto quente a cada 2 s (specs, _INDEX, inbox, anotações, a
listagem de 02_Memory e os ADRs "quentes": os 20 de número mais alto + os que nasceram/mudaram há < 10 min),
varredura completa a cada 60 s (edição num ADR antigo aparece em até 60 s). Status reconstruído 1,5 s após a
última mudança, com cache (texto por mtime+tamanho, git por HEAD); grafo em thread própria após 10 s de vault
quieto. O retrato _status.html é regravado no máximo a cada 30 s — na subida espera o 1º grafo (até 90 s) e no
desligamento grava o que estava pendente.

Fontes (raw/ do vault NUNCA é lida):
    01_Specs/*.md (1º nível)  status (frontmatter > "**Status:**" do corpo > tag do _INDEX),
                              checkboxes no arquivo e nas seções "Crit…"/"Fase…", frontmatter
                              de arquivamento, título (H1)
    00_Context/_INDEX.md      tag "[…]" da linha da spec (seção "## Specs" e "### Arquivadas")
                              e o "~NN%" dela — estimativa atual de andamento
    git do repo               docs/vault/<projeto>/01_Specs/ (cópia sincronizada do vault, opcional):
                              uma versão por commit → série de status/checkboxes por spec
    git do vault              <projeto>/01_Specs/ — só para antecipar a data de criação
    02_Memory/ADR-*.md        número, título, data, status, 1º módulo afetado
    02_Memory/_inbox/*.md     notas de sessão (vivas + as que já existiram no git do repo)
    04_Anotações/*.md         anotações livres

Ligação spec ↔ ADR/nota: o texto do ADR/nota cita o slug da spec, OU a spec cita "ADR-NNNN".
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time

from . import config
from .config import set_vault
from .model.graph_model import build_graph_safe
from .model.specs import PARADA_DIAS
from .model.status import build_model
from .render import write_html
from .server import serve




def main():
    for f in (sys.stdout, sys.stderr):   # log em UTF-8 também no Windows (lá o padrão de um pipe é o código de página)
        f.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="AI Second Brain: painel ao vivo de um vault do Obsidian (specs, ADRs, anotações e grafo).")
    ap.add_argument("modo", nargs="?", choices=("serve",), help="serve = painel ao vivo em http://localhost:PORTA")
    ap.add_argument("--vault", help="pasta do vault (padrão: " + config.VAULT + ")")
    ap.add_argument("--html", help="destino do HTML (padrão: <vault>/_status.html)")
    ap.add_argument("--json", help="exporta o modelo de dados neste caminho")
    ap.add_argument("--no-history", action="store_true", help="pula o histórico git (modo rápido)")
    ap.add_argument("--no-graph", action="store_true", help="retrato sem a aba Grafo (não usa networkx)")
    ap.add_argument("--port", type=int, default=int(os.environ.get("VAULT_PANEL_PORT", "8765")),
                    help="porta do modo serve (só 127.0.0.1; padrão 8765 ou $VAULT_PANEL_PORT)")
    ap.add_argument("--no-static", action="store_true", help="serve: não regrava o retrato _status.html")
    a = ap.parse_args()
    if a.vault:
        set_vault(a.vault)
    if not (os.path.isdir(os.path.join(config.VAULT, "01_Specs")) or os.path.isdir(os.path.join(config.VAULT, "02_Memory"))):
        ap.error(f"{config.VAULT}: não parece a pasta de um projeto do vault (sem 01_Specs/ nem 02_Memory/). "
                 "Aponte o projeto principal com --vault ou VAULT_PANEL_VAULT (ver local.env.example).")
    if a.modo == "serve":
        sys.exit(serve(a))
    html = a.html or os.path.join(config.VAULT, "_status.html")
    t0 = time.time()
    graph, gstate, gmsg, tgraph = None, "ausente", None, None
    if a.no_graph:
        model = build_model(a.no_history)
    else:   # o grafo (I/O no /mnt/c + networkx) roda em paralelo com o status
        box = {}

        def _g():
            tg = time.time()
            box["r"] = build_graph_safe(config.VAULT)
            box["t"] = time.time() - tg
        th = threading.Thread(target=_g, name="grafo")
        th.start()
        model = build_model(a.no_history)
        th.join()
        (graph, gstate, gmsg), tgraph = box["r"], box["t"]
    size = write_html(model, html, graph=graph, grafo_estado=gstate, grafo_msg=gmsg)
    if a.json:
        with open(a.json, "w", encoding="utf-8", errors="replace") as f:
            json.dump(model, f, ensure_ascii=False, indent=1)
    r = model["resumo"]
    por = " · ".join(f"{k} {v}" for k, v in sorted(r["specs_por_status"].items(), key=lambda kv: -kv[1]))
    print(f"vault_status: {r['specs_total']} specs ({r['specs_abertas']} abertas, {r['specs_arquivadas']} arquivadas;"
          f" {r['specs_paradas_30d']} paradas > {PARADA_DIAS} d)  [{por}]")
    print(f"  ADRs {r['adrs_total']} ({r['adrs_data_aproximada']} com data aproximada, {r['adrs_arquivados']}"
          f" arquivados) · notas {r['notas_total']} ({r['notas_por_tipo'].get('sessao', 0)} sessão,"
          f" {r['notas_por_tipo'].get('anotacao', 0)} anotação, {r['notas_consolidadas']} consolidadas)"
          f" + {r['notas_pendencias']} marcador{'es' if r['notas_pendencias'] != 1 else ''} de pendências · ligações spec↔ADR {r['ligacoes_spec_adr']},"
          f" spec↔nota {r['ligacoes_spec_nota']}")
    if model["com_historico"]:
        print(f"  histórico: {r.get('commits_specs_repo', 0)} commits de specs no repo,"
              f" {r.get('versoes_specs_lidas', 0)} versões lidas ({r.get('mudancas_mecanicas_ignoradas', 0)}"
              f" edições mecânicas em lote ignoradas); {r.get('commits_specs_vault', 0)} no git do vault")
    else:
        print("  histórico git: pulado (--no-history)")
    if a.no_graph:
        print("  grafo: pulado (--no-graph)")
    elif graph:
        mm = graph["metricas"]
        print(f"  grafo: {mm['nos']} nós · {mm['arestas']} arestas · {len(mm['nao_resolvidas'])} referências não"
              f" resolvidas · {len(mm['orfaos'])} órfãos ({tgraph:.1f} s, em paralelo)")
    else:
        print(f"  grafo {gstate}: {gmsg}", file=sys.stderr)
    if r.get("git_erros"):
        print(f"  ATENÇÃO: {len(r['git_erros'])} chamada(s) ao git falharam — histórico incompleto", file=sys.stderr)
    print(f"HTML: {html} ({size // 1024} KB)" + (f" · JSON: {a.json}" if a.json else ""))
    print(f"tempo: {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
