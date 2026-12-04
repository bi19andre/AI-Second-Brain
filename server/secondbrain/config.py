"""Configuração: caminhos do vault (mudam com --vault e na montagem de outro projeto: leia sempre config.X), repo e fuso."""
from __future__ import annotations

import os
from datetime import timedelta, timezone


try:
    from zoneinfo import ZoneInfo

    TZ = ZoneInfo("America/Sao_Paulo")
except Exception:  # sem tzdata: Brasília não tem horário de verão desde 2019
    TZ = timezone(timedelta(hours=-3))


# Projeto principal = pasta do vault cujas specs/ADRs o painel acompanha (VAULT_PANEL_VAULT; o vault-panel.sh/.ps1 lê o local.env)
VAULT = os.path.abspath(os.path.expanduser(os.environ.get("VAULT_PANEL_VAULT") or "."))
VAULT_ROOT = os.path.dirname(VAULT)       # o vault do Obsidian inteiro (todos os projetos)
PKG = os.path.dirname(os.path.abspath(__file__))   # o pacote (static/panel.html)
HERE = os.path.dirname(os.path.dirname(PKG))        # raiz do repo (local.modules.json, local.env)
# repo git com a cópia sincronizada do vault (histórico das specs); padrão = a própria pasta
REPO = os.environ.get("VAULT_PANEL_REPO") or HERE
REPO_VAULT = os.environ.get("VAULT_PANEL_REPO_VAULT") or "docs/vault/" + os.path.basename(VAULT)   # cópia do vault no repo
SPECS_DIR = os.path.join(VAULT, "01_Specs")
INDEX_MD = os.path.join(VAULT, "00_Context", "_INDEX.md")
MEMORY_DIR = os.path.join(VAULT, "02_Memory")
INBOX_DIR = os.path.join(MEMORY_DIR, "_inbox")
ANOT_DIR = os.path.join(VAULT, "04_Anotações")
LANCADOR = "vault-panel.ps1" if os.name == "nt" else "./vault-panel.sh"   # como o usuário sobe o painel (nas dicas)


def set_vault(path):
    """--vault: aponta as fontes para outro vault. O histórico git continua vindo do repo (REPO_VAULT) e do
    git do vault real (VAULT_ROOT) — com uma cópia, a série de status segue a do real."""
    global VAULT, SPECS_DIR, INDEX_MD, MEMORY_DIR, INBOX_DIR, ANOT_DIR
    VAULT = os.path.abspath(path)
    SPECS_DIR = os.path.join(VAULT, "01_Specs")
    INDEX_MD = os.path.join(VAULT, "00_Context", "_INDEX.md")
    MEMORY_DIR = os.path.join(VAULT, "02_Memory")
    INBOX_DIR = os.path.join(MEMORY_DIR, "_inbox")
    ANOT_DIR = os.path.join(VAULT, "04_Anotações")


LIVE_CACHE = None   # _LiveCache no modo serve; None no retrato (comportamento original, sem cache)
