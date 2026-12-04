"""Leitura do vault: cache por assinatura (modo ao vivo), projetos do vault e gravação atômica."""
from __future__ import annotations

import os

from . import config


def vault_projects(root):
    """Projetos do vault que o painel sabe ler: pasta de 1º nível com 01_Specs/*.md ou 02_Memory/ADR-*.md."""
    def tem(d, pred):
        try:
            with os.scandir(d) as it:
                return any(pred(e.name) for e in it)
        except OSError:
            return False
    out = []
    try:
        names = sorted(os.listdir(root), key=str.lower)
    except OSError:
        return out
    for n in names:
        p = os.path.join(root, n)
        if n.startswith(".") or n in ("raw", "assets") or not os.path.isdir(p):
            continue
        if tem(os.path.join(p, "01_Specs"), lambda f: f.endswith(".md")) or \
                tem(os.path.join(p, "02_Memory"), lambda f: f.startswith("ADR-")):
            out.append(n)
    return out


# ───────────────────────── utilidades ─────────────────────────

class _LiveCache:
    """Só no modo `serve` — o que não mudou entre reconstruções não é relido nem reparseado:
    texto de cada arquivo por (mtime, tamanho) — a assinatura vem do observador, sem stat extra —,
    parse de spec por texto (versões do git são imutáveis), `git log` por (repo, pathspec) enquanto o
    HEAD do repo não muda, e blobs `sha:caminho` para sempre."""

    def __init__(self):
        self.sigs = {}        # caminho absoluto -> (mtime_ns, tamanho): dicionário do observador
        self.texts = {}       # caminho -> (assinatura, texto)
        self.parse = {}       # texto -> parse_spec_text(texto)
        self.parse_used = set()
        self.logs = {}        # (repo, pathspec, renames) -> (HEAD, commits)
        self.blobs = {}       # (repo, "sha:caminho") -> texto|None
        self.heads = {}       # repo -> assinatura do HEAD nesta reconstrução

    def prune(self):
        """Poda o que ficou para trás (arquivo apagado, versão antiga de uma spec viva)."""
        if self.sigs:
            self.texts = {p: v for p, v in self.texts.items() if p in self.sigs}
        self.parse = {t: v for t, v in self.parse.items() if t in self.parse_used}
        self.parse_used = set()


def _sig_of(path):
    c = config.LIVE_CACHE
    if c is not None:
        s = c.sigs.get(path)
        if s is not None:
            return s
    try:
        st = os.stat(path)
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_size)


def _read_disk(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def _read(path):
    c = config.LIVE_CACHE
    if c is None:
        return _read_disk(path)
    sig = _sig_of(path)
    hit = c.texts.get(path)
    if hit is not None and sig is not None and hit[0] == sig:
        return hit[1]
    text = _read_disk(path)
    if sig is not None:
        c.texts[path] = (sig, text)
    return text


def _isfile(path):
    c = config.LIVE_CACHE
    if c is not None and path in c.sigs:
        return True
    return os.path.isfile(path)


def write_file_atomic(path, text):
    """Grava num temporário (dotfile, que o Obsidian ignora) e troca; se a troca for negada (arquivo aberto
    no Windows), grava direto."""
    tmp = os.path.join(os.path.dirname(os.path.abspath(path)), "." + os.path.basename(path) + ".tmp")
    try:
        with open(tmp, "w", encoding="utf-8", errors="replace") as f:
            f.write(text)
        os.replace(tmp, path)
    except OSError:
        with open(path, "w", encoding="utf-8", errors="replace") as f:
            f.write(text)
        try:
            os.remove(tmp)
        except OSError:
            pass
    return os.path.getsize(path)
