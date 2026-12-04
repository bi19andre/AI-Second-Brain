#!/usr/bin/env python3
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
import codecs
import glob
import hashlib
import json
import os
import re
import secrets
import signal
import subprocess
import sys
import threading
import time
import traceback
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

try:
    from zoneinfo import ZoneInfo

    TZ = ZoneInfo("America/Sao_Paulo")
except Exception:  # sem tzdata: Brasília não tem horário de verão desde 2019
    TZ = timezone(timedelta(hours=-3))

# Projeto principal = pasta do vault cujas specs/ADRs o painel acompanha (VAULT_PANEL_VAULT; o vault-panel.sh/.ps1 lê o local.env)
VAULT = os.path.abspath(os.path.expanduser(os.environ.get("VAULT_PANEL_VAULT") or "."))
VAULT_ROOT = os.path.dirname(VAULT)       # o vault do Obsidian inteiro (todos os projetos)
HERE = os.path.dirname(os.path.abspath(__file__))  # pasta da ferramenta (vault_graph.py, static/panel.html)
# repo git com a cópia sincronizada do vault (histórico das specs); padrão = a própria pasta
REPO = os.environ.get("VAULT_PANEL_REPO") or HERE
REPO_VAULT = os.environ.get("VAULT_PANEL_REPO_VAULT") or "docs/vault/" + os.path.basename(VAULT)   # cópia do vault no repo
SPECS_DIR = os.path.join(VAULT, "01_Specs")
INDEX_MD = os.path.join(VAULT, "00_Context", "_INDEX.md")
MEMORY_DIR = os.path.join(VAULT, "02_Memory")
INBOX_DIR = os.path.join(MEMORY_DIR, "_inbox")
ANOT_DIR = os.path.join(VAULT, "04_Anotações")
SPEC_EXCLUDE = {"_template.md"}
LANCADOR = "vault-panel.ps1" if os.name == "nt" else "./vault-panel.sh"   # como o usuário sobe o painel (nas dicas)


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


def no_wsl():
    """Linux do WSL (o Obsidian, então, roda no Windows)?"""
    if os.name == "nt":
        return False
    if os.environ.get("WSL_DISTRO_NAME"):
        return True
    try:
        with open("/proc/sys/kernel/osrelease", encoding="ascii", errors="replace") as f:
            return "microsoft" in f.read().lower()
    except OSError:
        return False


def obsidian_path(path):
    """Caminho absoluto para o link obsidian://open?path=…, como o Obsidian o enxerga. Windows, Linux e Mac: o próprio
    caminho. WSL (Obsidian no Windows): /mnt/c/Users/x → C:\\Users\\x, e caminho do Linux pela rede do WSL
    (\\\\wsl.localhost\\<distro>\\…); sem o nome da distro, None (sem link)."""
    if not path:
        return None
    path = os.path.abspath(path)
    if not no_wsl():
        return path
    m = re.match(r"/mnt/([a-zA-Z])(?=/|$)(.*)$", path)
    if m:
        return m.group(1).upper() + ":" + (m.group(2) or "/").replace("/", "\\")
    distro = os.environ.get("WSL_DISTRO_NAME")
    return "\\\\wsl.localhost\\" + distro + path.replace("/", "\\") if distro else None

RE_H1 = re.compile(r"(?m)^#[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$")
RE_HEADING = re.compile(r"^(#{1,6})[ \t]+(.*)$")
RE_CHECK = re.compile(r"^[ \t>]*- \[([ xX])\]")
RE_STATUS_LINE = re.compile(r"(?:\*\*Status:?\*\*:?|(?m:^>[ \t]*Status:))[ \t]*([^\n]*)")
RE_ADR_DATE = re.compile(r"(?:\*\*Data:?\*\*:?|(?m:^>[ \t]*Data:))[ \t]*(\d{4})-(\d{2})(?:-(\d{2}))?")
RE_ADR_MODULE = re.compile(r"\*\*M[óo]dulos?(?: afetados?)?:?\*\*:?[ \t]*([^\n]*)")
RE_ADR_CITE = re.compile(r"\bADR-0*(\d{1,4})((?:/0*\d{1,4})*)(?:[ \t]*(?:\.\.\.?|…)[ \t]*(?:ADR-)?0*(\d{1,4}))?")
# título de seção de critérios: começa (após numeração/emoji) por Critério(s) / Fase(s) / Faseamento
RE_CRIT_TITLE = re.compile(r"(?:criterios?|fases?|faseamento)\b")
RE_PCT = re.compile(r"~\s*(\d{1,3})\s*%")
RE_YM = re.compile(r"(\d{4})-(\d{2})(?:-(\d{2}))?")
RE_NAME_DATE = re.compile(r"(\d{4})-(\d{2})(?:-(\d{2}))?$")
RE_DAY_PREFIX = re.compile(r"^(\d{4})-(\d{2})-(\d{2})")

SPEC_STATUSES = ("rascunho", "aprovada", "em-desenvolvimento", "implementada", "arquivada",
                 "estudo", "guia", "desconhecido")
# só estes status "andam": estudo, guia e implementada não contam como parados
STATUS_QUE_PARAM = ("rascunho", "aprovada", "em-desenvolvimento", "desconhecido")
PARADA_DIAS = 30
LIGACAO_AMPLA = 5      # nota/ADR que cita ≥ 5 specs é referência ampla (auditoria, índice): liga, mas não é atividade
LINHA_EM_MASSA = 5     # linha idêntica mexida em ≥ 5 specs no mesmo commit = edição mecânica em lote
FAIXA_ADR_MAX = 50     # "ADR-0010..0015" expande até 50 números

def _load_modules():
    """Sinônimos de módulo (o gráfico de ADRs por módulo junta rótulos que são o mesmo módulo): arquivo local opcional,
    fora do git — VAULT_PANEL_MODULES ou ./local.modules.json = {"aliases": {"chave": "Nome"}, "keep_slash": ["chave"]}.
    Chave = o rótulo só com letras e dígitos, minúsculo e sem acento (ex.: "Login Social" → "loginsocial")."""
    p = os.environ.get("VAULT_PANEL_MODULES") or os.path.join(HERE, "local.modules.json")
    try:
        with open(p, encoding="utf-8") as fh:
            d = json.load(fh)
    except (OSError, ValueError):
        return {}, set()
    return dict(d.get("aliases") or {}), set(d.get("keep_slash") or [])


MODULE_ALIASES, MODULE_KEEP_SLASH = _load_modules()
GIT_ERRORS = []
ADR_STATUSES = ("aceito", "substituído", "revertido", "proposto", "outro", "arquivado")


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


_CACHE = None   # _LiveCache no modo serve; None no retrato (comportamento original, sem cache)


def _sig_of(path):
    c = _CACHE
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
    c = _CACHE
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
    c = _CACHE
    if c is not None and path in c.sigs:
        return True
    return os.path.isfile(path)


def _fold(s):
    """minúsculo e sem acento — para comparar rótulos escritos de jeitos diferentes."""
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def _iso(d):
    return d.isoformat() if d else None


def _mtime_date(path):
    if _CACHE is not None:
        s = _sig_of(path)
        return datetime.fromtimestamp(s[0] / 1e9, TZ).date() if s else None
    try:
        return datetime.fromtimestamp(os.path.getmtime(path), TZ).date()
    except OSError:
        return None


def _mk_date(y, m, d=None):
    try:
        return date(int(y), int(m), int(d) if d else 1)
    except (TypeError, ValueError):
        return None


def split_frontmatter(text):
    if text.startswith("\ufeff"):
        text = text[1:]
    if not text.startswith("---"):
        return {}, text
    m = re.match(r"---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)", text, re.S)
    if not m:
        return {}, text
    fm, key, mode, cont = {}, None, None, []

    def flush():
        if key is None or mode is None:
            return
        if mode == "lista":
            fm[key] = ", ".join(c.lstrip("- ").strip().strip('"').strip("'") for c in cont if c.strip())
        else:  # escalar em bloco: ">" dobra as linhas com espaço, "|" mantém as quebras
            fm[key] = ("\n" if mode.startswith("|") else " ").join(c.strip() for c in cont if c.strip())

    for ln in m.group(1).splitlines():
        mm = re.match(r"([A-Za-z_][\w-]*)[ \t]*:[ \t]*(.*?)[ \t]*$", ln)
        if mm and not ln[:1].isspace():
            flush()
            key, cont = mm.group(1).lower(), []
            val = (mm.group(2) or "").strip()
            if val in (">", ">-", ">+", "|", "|-", "|+"):
                mode, fm[key] = val, ""
            elif val == "":
                mode, fm[key] = "lista", ""
            else:
                mode, fm[key] = None, val.strip('"').strip("'").strip()
        elif key is not None and mode is not None and (ln[:1].isspace() or ln.lstrip().startswith("- ")):
            cont.append(ln)
    flush()
    if not fm:  # "---" era régua horizontal, não frontmatter: nada foi engolido
        return {}, text
    return fm, text[m.end():]


def first_h1(body):
    in_fence = False
    for ln in body.splitlines():
        if ln.lstrip().startswith(("```", "~~~")):
            in_fence = not in_fence
            continue
        if not in_fence:
            m = RE_H1.match(ln)
            if m:
                return m.group(1).strip()
    return None


def status_token(rest):
    """Primeiro token entre crases quando a linha começa por crase; senão a 1ª expressão."""
    rest = (rest or "").strip()
    if rest.startswith("`"):
        m = re.match(r"`([^`]+)`", rest)
        if m:
            return m.group(1).strip()
    tok = re.split(r"\s+[·—|(–-]\s|\s*\*\*|<br|\s*\(|\s+·", rest, maxsplit=1)[0]
    return tok.strip(" `*>.;,")


def norm_spec_status(raw):
    s = re.sub(r"^[\W_]+", "", _fold(raw)).strip(" `*>[]")   # tira emoji/marcadores do começo
    if not s:
        return "desconhecido"
    if s.startswith(("arquivad", "cancelad", "descontinuad")):
        return "arquivada"
    if s.startswith(("em-desenvolvimento", "em desenvolvimento", "em-andamento", "em andamento",
                     "implementacao", "em-implementacao", "em implementacao", "working", "em construcao",
                     "parcial")):
        return "em-desenvolvimento"
    if s.startswith(("implementad", "concluid", "entregue", "done", "finalizad")):
        return "implementada"
    if s.startswith(("aprovad", "approved")):
        return "aprovada"
    if s.startswith(("rascunho", "draft", "em-review", "em review", "em-revisao", "em revisao", "revisao",
                     "proposto", "proposta", "proposed", "em-discussao", "em discussao")):
        return "rascunho"
    if s.startswith("estudo"):
        return "estudo"
    if s.startswith(("viva", "vivo", "ativo", "ativa", "guia", "referencia")):
        return "guia"
    return "desconhecido"


def norm_adr_status(raw):
    s = _fold(raw).strip(" `*>[]")
    if s.startswith("arquivad"):
        return "arquivado"
    if s.startswith(("substitu", "superseded", "obsolet")):
        return "substituído"
    if s.startswith(("revertid", "reverted", "revogad", "desfeit", "rollback", "revoked")):
        return "revertido"
    if s.startswith(("aceit", "approved", "accepted", "implemented", "implementad", "aprovad", "vigente",
                     "em vigor", "ativo", "concluid", "entregue", "aplicad", "adotad", "corrigid", "resolvid")):
        return "aceito"
    if s.startswith(("propost", "proposed", "rascunho", "draft", "em discussao", "em-discussao")):
        return "proposto"
    return "outro"


def bracket_tag(cell):
    """Conteúdo do primeiro "[…]" (colchetes balanceados) no começo da célula."""
    cell = cell.lstrip()
    if not cell.startswith("["):
        return None
    depth = 0
    for i, ch in enumerate(cell):
        if ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                return cell[1:i].strip()
    return None


def _clean_heading(raw):
    t = re.sub(r"<[^>]*>", "", raw)
    t = re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]", r"\2", t)
    t = re.sub(r"\[\[([^\]]+)\]\]", r"\1", t)
    return re.sub(r"[`*]", "", t).strip()


def is_crit_heading(raw):
    """Seção de critérios = título que COMEÇA (após numeração, emoji ou marcação) por
    Critério(s) / Fase(s) / Faseamento. "Críticos", "Execução da fase 1", "escrita", "ênfase",
    "Rollout faseado" e títulos que só citam "critério" no meio ficam de fora."""
    t = re.sub(r"^[\W\d_]+", "", _fold(_clean_heading(raw)))
    return RE_CRIT_TITLE.match(t) is not None


def count_checks(text):
    """(feitos, total, feitos_crit, total_crit, seções) — crit = caixas sob seções de critérios
    (ver is_crit_heading; H1 nunca conta). Caixas dentro de bloco de código não contam."""
    done = total = cdone = ctotal = 0
    sec_level = None
    secs = []
    in_fence = False
    for ln in text.splitlines():
        if ln.lstrip().startswith(("```", "~~~")):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        h = RE_HEADING.match(ln)
        if h:
            lvl = len(h.group(1))
            if sec_level is not None and lvl <= sec_level:
                sec_level = None
            if sec_level is None and lvl >= 2 and is_crit_heading(h.group(2)):
                sec_level = lvl
                secs.append([_clean_heading(h.group(2))[:90], 0, 0])
            continue
        m = RE_CHECK.match(ln)
        if m:
            ok = m.group(1) in "xX"
            total += 1
            done += ok
            if sec_level is not None:
                ctotal += 1
                cdone += ok
                secs[-1][1] += ok
                secs[-1][2] += 1
    return done, total, cdone, ctotal, [{"titulo": t, "feitos": f, "total": n} for t, f, n in secs if n]


def parse_spec_cached(text):
    """parse_spec_text com memo por texto no modo ao vivo (o resultado é só lido, nunca alterado)."""
    c = _CACHE
    if c is None:
        return parse_spec_text(text)
    p = c.parse.get(text)
    if p is None:
        p = c.parse[text] = parse_spec_text(text)
    c.parse_used.add(text)
    return p


def cited_adr_numbers(text):
    """ADR-0042/0057 → {42, 57}; ADR-0010..0015 → 10 a 15 (faixa de até FAIXA_ADR_MAX)."""
    nums = set()
    for m in RE_ADR_CITE.finditer(text):
        last = int(m.group(1))
        nums.add(last)
        for extra in re.findall(r"\d{1,4}", m.group(2) or ""):
            last = int(extra)
            nums.add(last)
        if m.group(3):
            end = int(m.group(3))
            if last < end <= last + FAIXA_ADR_MAX:
                nums.update(range(last, end + 1))
    return nums


def slug_regex(slug):
    return re.compile(r"(?<![A-Za-z0-9_-])" + re.escape(slug) + r"(?![A-Za-z0-9_])")


def cites_slug(text, slug, rx):
    return slug in text and rx.search(text) is not None


# ───────────────────────── git ─────────────────────────

def git(repo, args, stdin=None):
    """stdout do git; falha (erro, timeout, "dubious ownership"…) vira aviso no stderr e em GIT_ERRORS."""
    cmd = " ".join(args[:2])
    try:
        # repo de outro dono (no Windows, o do WSL em \\wsl.localhost\…; no WSL, o do Windows em /mnt/c; no Linux, o de
        # outro usuário): o git recusa ("dubious ownership"). O painel só lê (git log): libera este repo só neste
        # comando, sem mexer no config global
        seguro = ["-c", "safe.directory=" + repo.replace("\\", "/")]
        r = subprocess.run(["git", *seguro, "-C", repo, "-c", "core.quotepath=off", *args],
                           input=stdin, capture_output=True, timeout=120)
    except (OSError, subprocess.TimeoutExpired) as e:
        GIT_ERRORS.append(f"{repo}: git {cmd}: {type(e).__name__}")
        print(f"aviso: git {cmd} em {repo} falhou ({type(e).__name__})", file=sys.stderr)
        return b""
    if r.returncode != 0:
        msg = r.stderr.decode("utf-8", "replace").strip().splitlines()
        GIT_ERRORS.append(f"{repo}: git {cmd}: {msg[0] if msg else 'código ' + str(r.returncode)}")
        print(f"aviso: git {cmd} em {repo} falhou: {' '.join(msg)[:300]}", file=sys.stderr)
        return b""
    return r.stdout


def _unquote_git_path(p):
    """Caminho entre aspas do git (C-style): escapes viram bytes; UTF-8 cru passa intacto."""
    if len(p) >= 2 and p[0] == '"' and p[-1] == '"':
        try:
            return codecs.escape_decode(p[1:-1].encode("utf-8"))[0].decode("utf-8", "replace")
        except Exception:
            return p[1:-1]
    return p


def head_sig(repo):
    """Assinatura barata do HEAD de um repo (lê .git/HEAD e a ref, sem subprocesso); None se não der."""
    def rd(p):
        with open(p, encoding="utf-8", errors="replace") as f:
            return f.read().strip()
    gd = os.path.join(repo, ".git")
    try:
        if os.path.isfile(gd):                      # worktree/submódulo: ".git" é um arquivo "gitdir: …"
            line = rd(gd)
            if not line.startswith("gitdir:"):
                return None
            gd = os.path.normpath(os.path.join(repo, line[7:].strip()))
        head = rd(os.path.join(gd, "HEAD"))
        if not head.startswith("ref:"):
            return head
        ref = head[4:].strip()
        common = gd
        if os.path.isfile(os.path.join(gd, "commondir")):
            common = os.path.normpath(os.path.join(gd, rd(os.path.join(gd, "commondir"))))
        for base in (gd, common):
            if os.path.isfile(os.path.join(base, ref)):
                return ref + "@" + rd(os.path.join(base, ref))
        for ln in rd(os.path.join(common, "packed-refs")).splitlines():
            if ln.endswith(" " + ref):
                return ref + "@" + ln.split()[0]
    except OSError:
        return None
    return None


def git_log_files(repo, pathspec, renames=False):
    """[(sha, data_local, [(status, caminho, caminho_antigo|None)])] do mais novo para o mais velho.
    renames=True liga a detecção de renomeação do git (similaridade padrão, 50%).
    No modo ao vivo o resultado fica em cache enquanto o HEAD do repo não muda (falha nunca é cacheada)."""
    c, key = _CACHE, (repo, pathspec, renames)
    head = c.heads.get(repo) if c is not None else None
    if head:
        hit = c.logs.get(key)
        if hit and hit[0] == head:
            return hit[1]
    nerr = len(GIT_ERRORS)
    commits = _git_log_files(repo, pathspec, renames)
    if head and len(GIT_ERRORS) == nerr:
        c.logs[key] = (head, commits)
    return commits


def _git_log_files(repo, pathspec, renames):
    out = git(repo, ["log", "-M" if renames else "--no-renames", "--format=%x1e%H%x1f%aI", "--name-status",
                     "--", pathspec])
    commits = []
    for block in out.decode("utf-8", "replace").split("\x1e")[1:]:
        lines = block.strip("\n").split("\n")
        if not lines or "\x1f" not in lines[0]:
            continue
        sha, iso = lines[0].split("\x1f", 1)
        try:
            d = datetime.fromisoformat(iso.strip()).astimezone(TZ).date()
        except ValueError:
            continue
        files = []
        for ln in lines[1:]:
            if not ln.strip():
                continue
            parts = ln.split("\t")
            if len(parts) < 2:
                continue
            old = _unquote_git_path(parts[1]) if len(parts) >= 3 else None
            files.append((parts[0][:1], _unquote_git_path(parts[-1]), old))
        commits.append((sha, d, files))
    return commits


def git_cat_blobs(repo, specs):
    """{"sha:caminho": texto|None} — uma chamada só a `git cat-file --batch`. No modo ao vivo só busca o
    que ainda não está no cache (blob de um commit não muda)."""
    specs = list(dict.fromkeys(specs))
    c = _CACHE
    if c is None:
        return _git_cat_blobs(repo, specs)
    missing = [sp for sp in specs if (repo, sp) not in c.blobs]
    if missing:
        nerr = len(GIT_ERRORS)
        got = _git_cat_blobs(repo, missing)
        if len(GIT_ERRORS) == nerr:
            c.blobs.update(((repo, sp), v) for sp, v in got.items())
        else:
            return {sp: c.blobs.get((repo, sp), got.get(sp)) for sp in specs}
    return {sp: c.blobs[(repo, sp)] for sp in specs}


def _git_cat_blobs(repo, specs):
    if not specs:
        return {}
    out = git(repo, ["cat-file", "--batch"], ("\n".join(specs) + "\n").encode("utf-8"))
    res, pos = {}, 0
    for spec in specs:
        nl = out.find(b"\n", pos)
        if nl < 0:
            res[spec] = None
            continue
        header = out[pos:nl].decode("utf-8", "replace")
        pos = nl + 1
        parts = header.rsplit(" ", 2)
        if len(parts) != 3 or parts[1] != "blob" or not parts[2].isdigit():
            res[spec] = None
            continue
        size = int(parts[2])
        res[spec] = out[pos:pos + size].decode("utf-8", "replace")
        pos += size + 1
    return res


def first_appearance(commits, prefix, name_filter):
    """{nome: data mais antiga} para arquivos diretamente sob prefix."""
    first = {}
    for _sha, d, files in commits:
        for _st, p, _old in files:
            if not p.startswith(prefix):
                continue
            rest = p[len(prefix):]
            if "/" in rest or not name_filter(rest):
                continue
            if rest not in first or d < first[rest]:
                first[rest] = d
    return first


# ───────────────────────── specs ─────────────────────────

def parse_spec_text(text):
    fm, body = split_frontmatter(text)
    head = "\n".join(body.splitlines()[:60])
    line = RE_STATUS_LINE.search(head)
    status_texto = line.group(1).strip() if line else ""
    body_tok = status_token(status_texto) if line else ""
    fm_status = fm.get("status", "")
    if fm_status:
        bruto, fonte = fm_status, "frontmatter"
        st = norm_spec_status(fm_status)
        if st == "desconhecido" and body_tok and norm_spec_status(body_tok) != "desconhecido":
            bruto, fonte, st = body_tok, "corpo", norm_spec_status(body_tok)
    elif body_tok:
        bruto, fonte, st = body_tok, "corpo", norm_spec_status(body_tok)
    else:
        bruto, fonte, st = "", None, "desconhecido"
    feitos, total, cf, ct, secs = count_checks(text)
    dm = RE_ADR_DATE.search(head)
    data_corpo = (_mk_date(*dm.groups()), dm.group(3) is None) if dm else (None, False)
    return {"fm": fm, "titulo": first_h1(body), "status": st, "status_bruto": bruto, "status_fonte": fonte,
            "status_texto": status_texto[:600], "feitos": feitos, "total": total, "crit_feitos": cf,
            "crit_total": ct, "crit_secoes": secs, "data_corpo": data_corpo}


def parse_index():
    """{slug: {tag, status, pct, secao, aliases}} — linhas da seção "## Specs" do _INDEX.
    aliases = nomes antigos citados na linha como "(era `x`, antes `y`)"."""
    out = {}
    in_specs, sub = False, "specs"
    for ln in _read(INDEX_MD).splitlines():
        if ln.startswith("## "):
            in_specs = ln[3:].strip().lower().startswith("specs")
            sub = "specs"
            continue
        if not in_specs:
            continue
        if ln.startswith("### "):
            sub = "arquivadas" if "arquivad" in _fold(ln) else _fold(ln[4:].strip())
            continue
        if not ln.lstrip().startswith("|"):
            continue
        parts = ln.split("|", 2)
        if len(parts) < 3:
            continue
        m = re.search(r"01_Specs/([^/)\]`|\s]+)\.md", parts[1])
        if not m:
            continue
        slug = m.group(1)
        tag = bracket_tag(parts[2])
        if tag is None:
            continue
        pm = RE_PCT.search(tag)
        first = re.split(r"[\s·;,]+", tag.strip(), maxsplit=1)[0]
        aliases = []
        for par in re.findall(r"\(((?:era|antes|ex)\b[^)]*)\)", parts[2]):
            aliases += [a for a in re.findall(r"`([a-z0-9][a-z0-9-]{5,})`", par) if a != slug]
        entry = {"tag": tag, "status": norm_spec_status(first), "pct": int(pm.group(1)) if pm else None,
                 "secao": sub, "nao_iniciada": "nao iniciad" in _fold(tag), "aliases": aliases}
        # a linha em "Arquivadas" é a mais recente quando a spec aparece nas duas
        if slug not in out or sub == "arquivadas":
            out[slug] = entry
    return out


def _line_delta(old, new):
    """(linhas acrescentadas, linhas removidas) — sem espaços nas pontas e sem linhas em branco."""
    a = Counter(ln.strip() for ln in (old or "").splitlines() if ln.strip())
    b = Counter(ln.strip() for ln in (new or "").splitlines() if ln.strip())
    return set((b - a).keys()), set((a - b).keys())


def _real_changes(changes):
    """changes = {slug: (texto_anterior|None, parsed_anterior|None, texto, parsed)} de UM commit (ou do
    vault vivo contra o último commit). Devolve {slug: True/False}: False = a spec só recebeu linhas que
    o mesmo lote pôs/tirou em ≥ LINHA_EM_MASSA specs (aviso colado em 40 specs de uma vez), ou só espaço.
    Mudança de status ou de contagem de caixas sempre conta."""
    deltas = {slug: _line_delta(c[0], c[2]) for slug, c in changes.items() if c[0] is not None}
    freq = Counter()
    for add_, rem in deltas.values():
        freq.update(("+", ln) for ln in add_)
        freq.update(("-", ln) for ln in rem)
    em_massa = {k for k, n in freq.items() if n >= LINHA_EM_MASSA}
    out = {}
    for slug, (old_t, old_p, _t, new_p) in changes.items():
        if old_t is None:
            out[slug] = True  # 1ª versão conhecida
            continue
        if old_p and (old_p["status"], old_p["feitos"], old_p["total"]) != (new_p["status"], new_p["feitos"],
                                                                            new_p["total"]):
            out[slug] = True
            continue
        add_, rem = deltas[slug]
        keys = {("+", ln) for ln in add_} | {("-", ln) for ln in rem}
        out[slug] = bool(keys) and not keys <= em_massa
    return out


def collect_specs(no_history, stats):
    files = sorted(f for f in os.listdir(SPECS_DIR)
                   if f.endswith(".md") and f not in SPEC_EXCLUDE
                   and _isfile(os.path.join(SPECS_DIR, f)))
    index = parse_index()
    specs = {}
    for f in files:
        slug = f[:-3]
        path = os.path.join(SPECS_DIR, f)
        text = _read(path)
        p = parse_spec_cached(text)
        specs[slug] = {"slug": slug, "path": path, "text": text, "parsed": p, "historico_raw": [],
                       "git_first": None, "git_first_is_history_start": False, "git_last": None,
                       "git_last_text": None, "live_changed": True, "vault_first": None,
                       "mtime": _mtime_date(path), "aliases": [], "link_names": [slug]}
    for slug, idx in index.items():   # nome antigo citado no _INDEX também liga ADR/nota à spec
        if slug in specs:
            specs[slug]["link_names"] += [a for a in idx["aliases"] if len(a) >= 12]
    stats["historico_inicio"] = None
    stats["mudancas_mecanicas_ignoradas"] = 0
    if no_history:
        return specs, index

    prefix = REPO_VAULT + "/01_Specs/"

    def top(p):  # nome (sem .md) de um arquivo de 1º nível de 01_Specs; senão None
        if not p or not p.startswith(prefix):
            return None
        rest = p[len(prefix):]
        return rest[:-3] if "/" not in rest and rest.endswith(".md") else None

    commits = git_log_files(REPO, prefix, renames=True)
    stats["commits_specs_repo"] = len(commits)
    history_start = min((d for _s, d, _f in commits), default=None)
    stats["historico_inicio"] = _iso(history_start)

    # spec renomeada: o histórico do nome antigo passa para o nome atual. Fontes: "(era `x`, antes `y`)"
    # na linha do _INDEX (reescrita pesada o git não reconhece) e as renomeações que o git detecta.
    historic, renames = set(), {}
    for _sha, _d, fls in commits:
        for st, p, old in fls:
            n, o = top(p), top(old)
            historic.update(x for x in (n, o) if x)
            if st == "R" and n and o and o != n:
                renames.setdefault(o, n)
    alias = {}
    for slug, idx in index.items():
        if slug not in specs:
            continue
        for a in idx["aliases"]:
            rx = re.compile(re.escape(a) + r"(?:-\d{4}-\d{2}(?:-\d{2})?)?")
            for n in historic:
                if n not in specs and rx.fullmatch(n):
                    alias[n] = slug
    for o, n in renames.items():
        if o in specs or o in alias:
            continue
        seen = {o}
        while n not in specs and n in renames and n not in seen:
            seen.add(n)
            n = renames[n]
        n = alias.get(n, n)
        if n in specs:
            alias[o] = n
    for o, n in sorted(alias.items()):
        specs[n]["aliases"].append(o)
        specs[n]["link_names"].append(o)

    wanted = []
    for sha, d, fls in commits:
        for st, p, _old in fls:
            n = top(p)
            slug = n if n in specs else alias.get(n)
            if not slug:
                continue
            s = specs[slug]
            if s["git_first"] is None or d < s["git_first"]:
                s["git_first"] = d
            if st in "AMRC":
                wanted.append((sha, d, slug, f"{sha}:{p}"))
    blobs = git_cat_blobs(REPO, [w[3] for w in wanted])
    stats["versoes_specs_lidas"] = sum(1 for v in blobs.values() if v is not None)

    # do commit mais velho para o mais novo: cada versão contra a anterior da mesma spec
    por_commit = {}
    for sha, d, slug, key in reversed(wanted):
        por_commit.setdefault(sha, (d, []))[1].append((slug, key))
    prev = {}
    for sha, (d, items) in por_commit.items():
        changes = {}
        for slug, key in items:
            txt = blobs.get(key)
            if txt is None:
                continue
            pv = parse_spec_cached(txt)
            specs[slug]["historico_raw"].append((d, sha, pv))
            old_t, old_p = prev.get(slug, (None, None))
            changes[slug] = (old_t, old_p, txt, pv)
            prev[slug] = (txt, pv)
        for slug, real in _real_changes(changes).items():
            s = specs[slug]
            if real:
                s["git_last"] = d if s["git_last"] is None or d > s["git_last"] else s["git_last"]
            else:
                stats["mudancas_mecanicas_ignoradas"] += 1
    # vault vivo contra a última versão sincronizada (o lote mecânico pode estar só no vault)
    live = {slug: (prev[slug][0], prev[slug][1], s["text"], s["parsed"])
            for slug, s in specs.items() if slug in prev}
    for slug, real in _real_changes(live).items():
        specs[slug]["live_changed"] = real
    for slug, s in specs.items():
        if slug in prev:
            s["git_last_text"] = prev[slug][0]
            if s["git_last"] is None:
                s["git_last"] = s["git_first"]
        s["git_first_is_history_start"] = bool(s["git_first"] and history_start and s["git_first"] == history_start)
    vcommits = git_log_files(VAULT_ROOT, os.path.basename(VAULT) + "/01_Specs/")
    stats["commits_specs_vault"] = len(vcommits)
    vfirst = first_appearance(vcommits, os.path.basename(VAULT) + "/01_Specs/", lambda n: n.endswith(".md"))
    for name, d in vfirst.items():
        slug = name[:-3] if name[:-3] in specs else alias.get(name[:-3])
        if slug and (specs[slug]["vault_first"] is None or d < specs[slug]["vault_first"]):
            specs[slug]["vault_first"] = d
    return specs, index


def build_spec_models(specs, index, today):
    models = []
    for slug, s in specs.items():
        p = s["parsed"]
        idx = index.get(slug)
        st, fonte, bruto = p["status"], p["status_fonte"], p["status_bruto"]
        if st == "desconhecido" and idx and idx["status"] != "desconhecido":
            st, fonte = idx["status"], "_INDEX"
            bruto = bruto or idx["tag"]
        fm = p["fm"]
        arquivada = st == "arquivada"

        # histórico: um ponto por dia (a última versão do dia), do mais velho p/ o mais novo
        per_day = {}
        for d, _sha, pv in s["historico_raw"]:  # já vem do mais velho → mais novo; o último do dia vence
            per_day[d] = pv
        points = []
        for d in sorted(per_day):
            pv = per_day[d]
            hst = pv["status"]
            if hst == "desconhecido" and fonte == "_INDEX":
                hst = st  # o arquivo nunca declarou status: vale o do _INDEX ao longo do tempo
            points.append({"data": d.isoformat(), "status": hst, "feitos": pv["feitos"], "total": pv["total"],
                           "crit_feitos": pv["crit_feitos"], "crit_total": pv["crit_total"]})
        points.append({"data": today.isoformat(), "status": st, "feitos": p["feitos"], "total": p["total"],
                       "crit_feitos": p["crit_feitos"], "crit_total": p["crit_total"], "hoje": True})
        compact = []
        for pt in points:
            key = (pt["status"], pt["feitos"], pt["total"], pt["crit_feitos"], pt["crit_total"])
            if compact and compact[-1]["data"] == pt["data"]:
                compact[-1] = pt
            elif compact and not pt.get("hoje") and key == (compact[-1]["status"], compact[-1]["feitos"],
                                                             compact[-1]["total"], compact[-1]["crit_feitos"],
                                                             compact[-1]["crit_total"]):
                continue
            else:
                compact.append(pt)

        # criação: 1ª aparição no git (repo ou vault, a mais antiga). O git do repo começa em 23/06/2026:
        # quem já estava no 1º commit tem ali só o corte do histórico, não a criação — vale então a linha
        # "Data:" da própria spec, senão o dia 01 do mês do nome, senão o corte (marcado aproximado).
        m = RE_NAME_DATE.search(slug)
        name_date = _mk_date(m.group(1), m.group(2), m.group(3)) if m else None
        body_date, body_aprox = p["data_corpo"]
        firsts = [(d, src) for d, src in ((s["git_first"], "git"), (s["vault_first"], "git-vault")) if d]
        git_first = min(firsts)[0] if firsts else None
        if firsts:
            criada, criada_fonte = min(firsts)
            aprox = False
            if s["git_first_is_history_start"] and criada == s["git_first"]:
                if body_date and body_date <= criada:
                    criada, criada_fonte, aprox = body_date, "linha Data da spec (anterior ao histórico)", body_aprox
                elif name_date and name_date <= criada:
                    criada, criada_fonte, aprox = name_date, "mês no nome (anterior ao histórico)", not m.group(3)
                else:
                    criada_fonte, aprox = "início do histórico (criada nesta data ou antes)", True
        elif body_date:
            criada, criada_fonte, aprox = body_date, "linha Data da spec", body_aprox
        elif name_date:
            criada, criada_fonte, aprox = name_date, "nome", not m.group(3)
        else:
            criada, criada_fonte, aprox = s["mtime"], "mtime", True

        # última mudança do próprio arquivo (commits só com edição mecânica em lote não contam)
        ultima = s["git_last"]
        if ultima is None or s["live_changed"]:
            cands = [d for d in (ultima, s["mtime"]) if d]
            ultima = max(cands) if cands else None

        arq_em = None
        if fm.get("arquivado_em"):
            mm = RE_YM.search(fm["arquivado_em"])
            arq_em = _mk_date(*mm.groups()) if mm else None
        if arquivada and not arq_em and idx:
            mm = RE_YM.search(idx["tag"])
            arq_em = _mk_date(*mm.groups()) if mm else None
        if arquivada and not arq_em:
            for pt in compact:
                if pt["status"] == "arquivada":
                    arq_em = date.fromisoformat(pt["data"])
                    break

        if p["crit_total"] > 0:
            crit = {"feitos": p["crit_feitos"], "total": p["crit_total"], "base": "secoes",
                    "secoes": p["crit_secoes"]}
        else:
            crit = {"feitos": p["feitos"], "total": p["total"], "base": "arquivo", "secoes": []}
        # "no ar"/"viva"/entregue sem nenhuma caixa marcada: as caixas nunca foram mantidas — 0% enganaria
        tag_f = _fold(idx["tag"]) if idx else ""
        no_ar = bool(re.search(r"\bno ar\b|\bviva\b|\bentregue\b|\bimplementad", tag_f)) or st in ("implementada", "guia")
        if arquivada:
            pct, pct_fonte = None, "arquivada"
        elif idx and idx["pct"] is not None:
            pct, pct_fonte = idx["pct"], "_INDEX"
        elif idx and idx["nao_iniciada"]:
            pct, pct_fonte = 0, "_INDEX (não iniciada)"
        elif crit["total"] > 0 and crit["feitos"] == 0 and no_ar:
            pct, pct_fonte = None, "no ar, caixas nunca marcadas"
        elif crit["total"] > 0:
            pct, pct_fonte = round(100 * crit["feitos"] / crit["total"]), "critérios"
        else:
            pct, pct_fonte = None, None

        models.append({
            "slug": slug, "arquivo": f"01_Specs/{slug}.md", "titulo": p["titulo"] or slug,
            "status": st, "status_bruto": bruto, "status_fonte": fonte, "status_texto": p["status_texto"],
            "arquivada": arquivada, "conta_parada": (not arquivada) and st in STATUS_QUE_PARAM,
            "index": ({k: idx[k] for k in ("tag", "status", "pct", "secao")} if idx else None),
            "status_divergente": bool(idx and idx["status"] not in ("desconhecido", st)
                                      and not (st == "guia" and idx["status"] == "guia")),
            "andamento_pct": pct, "andamento_fonte": pct_fonte,
            "checkboxes": {"feitos": p["feitos"], "total": p["total"],
                           "crit_feitos": p["crit_feitos"], "crit_total": p["crit_total"]},
            "criterios": crit,
            "criada_em": _iso(criada), "criada_aproximada": aprox, "criada_fonte": criada_fonte,
            "primeira_aparicao_git": _iso(git_first), "renomeada_de": s["aliases"],
            "arquivado_em": _iso(arq_em), "motivo": fm.get("motivo") or None,
            "substituido_por": fm.get("substituido_por") or None,
            "ultima_mudanca": _iso(ultima),
            "historico": compact,
            "_text": s["text"], "_link_names": s["link_names"],
        })
    return models


# ───────────────────────── ADRs ─────────────────────────

def collect_adrs():
    adrs = []
    for path in sorted(glob.glob(os.path.join(MEMORY_DIR, "ADR-*.md"))):
        name = os.path.basename(path)
        text = _read(path)
        fm, body = split_frontmatter(text)
        m = re.match(r"ADR-0*(\d+)", name)
        num = int(m.group(1)) if m else None
        head = "\n".join(body.splitlines()[:40])

        data, aprox = None, False
        dm = RE_ADR_DATE.search(head)
        if dm:
            data, aprox = _mk_date(*dm.groups()), dm.group(3) is None
        title = first_h1(body) or name[:-3]
        if data is None:
            dm = re.search(r"(\d{4})-(\d{2})-(\d{2})", title)
            if dm:
                data = _mk_date(*dm.groups())
        if data is None and fm.get("date"):
            dm = RE_YM.search(fm["date"])
            if dm:
                data, aprox = _mk_date(*dm.groups()), dm.group(3) is None
        if data is None:
            dm = re.search(r"(\d{4})-(\d{2})\.md$", name)
            if dm:
                data, aprox = _mk_date(dm.group(1), dm.group(2)), True

        # status: a linha "Status" vale; "substituído" vence o frontmatter "arquivado" (quase todo ADR
        # arquivado foi substituído, e a série "Substituído" ficaria vazia). Arquivamento vira campo à parte.
        sm = RE_STATUS_LINE.search(head)
        linha = sm.group(1).strip() if sm else ""
        fm_st = fm.get("status", "")
        bruto = status_token(linha) if sm else fm_st
        st = norm_adr_status(bruto)
        if st == "outro" and fm_st and norm_adr_status(fm_st) != "outro":
            st = norm_adr_status(fm_st)
        if st == "substituído" and re.match(r"\W*substitu\w*\s+parcial", _fold(linha)):
            st = "aceito"  # substituído só em parte: a decisão segue valendo
        arquivado = _fold(fm_st).startswith("arquivad")
        if arquivado and st != "substituído":
            st = "arquivado"

        mm = RE_ADR_MODULE.search(head)
        mod = clean_module(mm.group(1)) if mm else ""
        adrs.append({"id": f"ADR-{num}" if num is not None else name[:-3], "num": num, "arquivo": name,
                     "titulo": title, "data": _iso(data), "data_aproximada": aprox, "status": st,
                     "arquivado": arquivado, "status_bruto": (bruto or "")[:160],
                     "modulo_bruto": mod, "_mod": mod, "_text": text})
    # mesmo módulo escrito de jeitos diferentes ("Login Social" × "LoginSocial", e os sinônimos do local.modules.json)
    # vira um rótulo só
    by_key = defaultdict(Counter)
    for a in adrs:
        k = module_key(a["_mod"])
        canon = MODULE_ALIASES.get(k)
        if canon:
            a["_mod"], k = canon, module_key(canon)
        a["_mkey"] = k
        if k:
            by_key[k][a["_mod"]] += 1
    for a in adrs:
        k = a["_mkey"]
        a["modulo"] = by_key[k].most_common(1)[0][0] if k else "(sem módulo)"
        a.pop("_mod", None)
    return adrs


def module_key(label):
    return re.sub(r"[^a-z0-9]", "", _fold(label))


def clean_module(raw):
    """1º módulo da linha "Módulos afetados": sem link/marcação, cortado no 1º separador
    (vírgula, parêntese, ponto e vírgula, " / ", "▸", " — ", "→", "·"; "/" colado só quando não é
    parte do nome, como "IA/LLM"), sem sufixo "_Module"."""
    mod = re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]", r"\2", raw)
    mod = re.sub(r"\[\[([^\]]+)\]\]", r"\1", mod)
    mod = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", mod)
    mod = mod.replace("`", "").replace("*", "").strip()
    mod = re.split(r"[,(;]", mod, maxsplit=1)[0]
    mod = re.split(r"\s+[/—–→▸·|]\s+|[▸→·]", mod, maxsplit=1)[0].strip()
    if "/" in mod and module_key(mod) not in MODULE_KEEP_SLASH:
        mod = mod.split("/", 1)[0]
    mod = re.sub(r"_(module|modulo)$", "", mod.strip(), flags=re.I).replace("_", " ")
    return mod.strip(" .:-—–")


# ───────────────────────── anotações ─────────────────────────

def collect_notes(no_history, stats):
    notes = {}
    live_inbox = set()
    if os.path.isdir(INBOX_DIR):
        live_inbox = {n for n in os.listdir(INBOX_DIR)
                      if n.endswith(".md") and not n.startswith("_") and _isfile(os.path.join(INBOX_DIR, n))}
    hist = {}
    if not no_history:
        prefix = REPO_VAULT + "/02_Memory/_inbox/"
        commits = git_log_files(REPO, prefix)
        stats["commits_inbox_repo"] = len(commits)
        for sha, d, files in commits:  # mais novo → mais velho
            for st, p, _old in files:
                if not p.startswith(prefix):
                    continue
                name = p[len(prefix):]
                if "/" in name or not name.endswith(".md") or name.startswith("_"):
                    continue
                h = hist.setdefault(name, {"first": d, "last_key": None})
                h["first"] = min(h["first"], d)
                if h["last_key"] is None and st in "AM":
                    h["last_key"] = f"{sha}:{p}"
    need = [h["last_key"] for n, h in hist.items() if n not in live_inbox and h["last_key"]]
    blobs = git_cat_blobs(REPO, need)
    for name in sorted(live_inbox | set(hist)):
        live = name in live_inbox
        text = _read(os.path.join(INBOX_DIR, name)) if live else (blobs.get(hist[name]["last_key"]) or "")
        dm = RE_DAY_PREFIX.match(name)
        if dm:
            d = _mk_date(*dm.groups())
        elif name in hist:
            d = hist[name]["first"]
        else:
            d = _mtime_date(os.path.join(INBOX_DIR, name))
        _fm, body = split_frontmatter(text)
        notes["inbox/" + name] = {"id": "inbox/" + name, "arquivo": "02_Memory/_inbox/" + name,
                                  "titulo": first_h1(body) or name[:-3], "data": _iso(d), "tipo": "sessao",
                                  "consolidada": not live, "pendencias": "PENDENCIAS" in name.upper(),
                                  "_text": text}
    # 04_Anotações — data = 1ª aparição no git (repo ou vault), senão mtime
    firsts = {}
    if not no_history:
        pre = REPO_VAULT + "/04_Anotações/"
        firsts = first_appearance(git_log_files(REPO, pre), pre, lambda n: n.endswith(".md"))
        vpre = os.path.basename(VAULT) + "/04_Anotações/"
        for n, d in first_appearance(git_log_files(VAULT_ROOT, vpre), vpre, lambda n: n.endswith(".md")).items():
            firsts[n] = min(d, firsts.get(n, d))
    if os.path.isdir(ANOT_DIR):
        for name in sorted(os.listdir(ANOT_DIR)):
            path = os.path.join(ANOT_DIR, name)
            if not name.endswith(".md") or not _isfile(path):
                continue
            text = _read(path)
            _fm, body = split_frontmatter(text)
            d = firsts.get(name) or _mtime_date(path)
            notes["anotacao/" + name] = {"id": "anotacao/" + name, "arquivo": "04_Anotações/" + name,
                                         "titulo": first_h1(body) or name[:-3], "data": _iso(d),
                                         "tipo": "anotacao", "consolidada": False, "pendencias": False,
                                         "_text": text}
    return list(notes.values())


# ───────────────────────── modelo ─────────────────────────

def build_model(no_history):
    t0 = time.time()
    now = datetime.now(TZ)
    today = now.date()
    stats = {}
    GIT_ERRORS.clear()
    specs_raw, index = collect_specs(no_history, stats)
    specs = build_spec_models(specs_raw, index, today)
    adrs = collect_adrs()
    notes = collect_notes(no_history, stats)

    adr_by_num = {a["num"]: a for a in adrs if a["num"] is not None}
    adr_by_id = {a["id"]: a for a in adrs}
    for a in adrs:
        a["specs"] = []
    for n in notes:
        n["specs"] = []
    via_by_spec, notes_by_spec = {}, {}
    for sp in specs:
        slug = sp["slug"]
        names = [(nm, slug_regex(nm)) for nm in dict.fromkeys(sp["_link_names"])]

        def cites(text):
            return any(cites_slug(text, nm, rx) for nm, rx in names)

        via = {}
        for num in cited_adr_numbers(sp["_text"]):
            if num in adr_by_num:
                via[adr_by_num[num]["id"]] = "spec"
        for a in adrs:
            if cites(a["_text"]):
                via[a["id"]] = "ambos" if via.get(a["id"]) == "spec" else "adr"
        linked_notes = [n for n in notes if cites(n["_text"])]
        for aid in via:
            adr_by_id[aid]["specs"].append(slug)
        for n in linked_notes:
            n["specs"].append(slug)
        via_by_spec[slug], notes_by_spec[slug] = via, linked_notes
        sp["adrs"] = [{"id": aid, "via": v} for aid, v in
                      sorted(via.items(), key=lambda kv: (adr_by_id[kv[0]]["data"] or "", kv[0]), reverse=True)]
        sp["notas"] = [n["id"] for n in sorted(linked_notes, key=lambda n: n["data"] or "", reverse=True)]

    # última atividade: referência ampla (nota/ADR que cita ≥ LIGACAO_AMPLA specs, como a auditoria do
    # vault que lista as paradas) continua ligada no detalhe, mas não conta como atividade da spec
    for n in notes:
        n["ampla"] = len(n["specs"]) >= LIGACAO_AMPLA
    for a in adrs:
        a["ampla"] = len(a["specs"]) >= LIGACAO_AMPLA
    for sp in specs:
        via, linked_notes = via_by_spec[sp["slug"]], notes_by_spec[sp["slug"]]
        cands = []
        if sp["ultima_mudanca"]:
            cands.append((sp["ultima_mudanca"], "spec"))
        adr_dates = [(adr_by_id[aid]["data"], aid) for aid, v in via.items()
                     if adr_by_id[aid]["data"] and (v != "adr" or not adr_by_id[aid]["ampla"])]
        if adr_dates:
            cands.append(max(adr_dates))
        note_dates = [(n["data"], n["id"]) for n in linked_notes
                      if n["data"] and not n["pendencias"] and not n["ampla"]]
        if note_dates:
            cands.append((max(note_dates)[0], "nota"))
        if cands:
            d, src = max(cands, key=lambda c: (c[0], c[1] == "spec"))
            sp["ultima_atividade"], sp["ultima_atividade_fonte"] = d, src
            sp["dias_parada"] = (today - date.fromisoformat(d)).days
        else:
            sp["ultima_atividade"] = sp["ultima_atividade_fonte"] = sp["dias_parada"] = None
        sp["parada"] = bool(sp["conta_parada"] and (sp["dias_parada"] or 0) > PARADA_DIAS)

    for coll in (specs, adrs, notes):
        for item in coll:
            for k in ("_text", "_mkey", "_link_names"):
                item.pop(k, None)
    specs.sort(key=lambda s: s["slug"])
    adrs.sort(key=lambda a: (a["data"] or "", a["num"] or 0), reverse=True)
    notes.sort(key=lambda n: (n["data"] or "", n["id"]), reverse=True)

    abertas = [s for s in specs if not s["arquivada"]]
    notas_graf = [n for n in notes if not n["pendencias"]]   # os marcadores *PENDENCIAS* ficam à parte
    stats["git_erros"] = list(GIT_ERRORS)
    resumo = {
        "specs_total": len(specs), "specs_abertas": len(abertas),
        "specs_arquivadas": len(specs) - len(abertas),
        "specs_por_status": dict(Counter(s["status"] for s in specs)),
        "specs_paradas_30d": sum(1 for s in specs if s["parada"]),
        "specs_com_pct_index": sum(1 for s in specs if s["index"] and s["index"]["pct"] is not None),
        "adrs_total": len(adrs), "adrs_por_status": dict(Counter(a["status"] for a in adrs)),
        "adrs_arquivados": sum(1 for a in adrs if a["arquivado"]),
        "adrs_data_aproximada": sum(1 for a in adrs if a["data_aproximada"]),
        "adrs_sem_data": sum(1 for a in adrs if not a["data"]),
        "notas_total": len(notas_graf), "notas_por_tipo": dict(Counter(n["tipo"] for n in notas_graf)),
        "notas_consolidadas": sum(1 for n in notas_graf if n["consolidada"]),
        "notas_pendencias": sum(1 for n in notes if n["pendencias"]),
        "ligacoes_spec_adr": sum(len(s["adrs"]) for s in specs),
        "ligacoes_spec_nota": sum(len(s["notas"]) for s in specs),
        **stats,
    }
    return {
        "gerado_em": now.isoformat(timespec="seconds"), "hoje": today.isoformat(), "fuso": "America/Sao_Paulo",
        "com_historico": not no_history, "tempo_s": round(time.time() - t0, 2),
        "regras": {"parada_dias": PARADA_DIAS, "status_que_param": list(STATUS_QUE_PARAM),
                   "ligacao_ampla": LIGACAO_AMPLA, "linha_em_massa": LINHA_EM_MASSA},
        "projeto": os.path.basename(VAULT), "projetos": vault_projects(os.path.dirname(VAULT)),
        "fontes": {"vault": VAULT, "index": INDEX_MD, "repo": REPO, "obsidian_base": obsidian_path(VAULT),
                   "historico_specs": f"{REPO}:{REPO_VAULT}/01_Specs/",
                   "historico_vault": f"{VAULT_ROOT}:{os.path.basename(VAULT)}/01_Specs/",
                   "inbox_git": f"{REPO}:{REPO_VAULT}/02_Memory/_inbox/"},
        "resumo": resumo, "specs": specs, "adrs": adrs, "notas": notes,
    }


# ── outros projetos (título = seletor): mesmo modelo, montado sob demanda, sem histórico git (a cópia do vault no repo
#    é só a do projeto principal). build_model lê os caminhos globais (VAULT…): uma montagem por vez, com a trava ──
MODEL_LOCK = threading.RLock()
_BASE = [None]          # vault principal do `serve` (o do histórico git)
_PROJ = {}              # projeto -> (assinatura dos arquivos, corpo JSON)


def _project_sig(path):
    """Assinatura barata do que o modelo lê: specs (1º nível), ADRs, inbox, anotações e o _INDEX."""
    sig = []
    for sub in ("01_Specs", "02_Memory", os.path.join("02_Memory", "_inbox"), "04_Anotações"):
        try:
            with os.scandir(os.path.join(path, sub)) as it:
                for e in it:
                    if e.name.endswith(".md"):
                        st = e.stat()
                        sig.append((sub, e.name, st.st_mtime_ns, st.st_size))
        except OSError:
            pass
    try:
        st = os.stat(os.path.join(path, "00_Context", "_INDEX.md"))
        sig.append(("_INDEX", st.st_mtime_ns, st.st_size))
    except OSError:
        pass
    return hash(tuple(sorted(sig, key=repr)))


def project_json(name):
    """Corpo de /data.json?projeto=NOME (None se o nome não é um projeto do vault — nada de caminho livre)."""
    global VAULT, SPECS_DIR, INDEX_MD, MEMORY_DIR, INBOX_DIR, ANOT_DIR
    root = os.path.dirname(_BASE[0] or VAULT)
    if name not in vault_projects(root):
        return None
    pdir = os.path.join(root, name)
    sig = _project_sig(pdir)
    hit = _PROJ.get(name)
    if hit and hit[0] == sig:
        return hit[1]
    with MODEL_LOCK:
        saved = (VAULT, SPECS_DIR, INDEX_MD, MEMORY_DIR, INBOX_DIR, ANOT_DIR)
        try:
            set_vault(pdir)
            model = build_model(True)
        finally:
            VAULT, SPECS_DIR, INDEX_MD, MEMORY_DIR, INBOX_DIR, ANOT_DIR = saved
    body = json.dumps(model, ensure_ascii=False, separators=(",", ":")).encode("utf-8", "replace")
    _PROJ[name] = (sig, body)
    return body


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


PANEL_HTML = os.path.join(HERE, "static", "panel.html")   # front compilado (web/, npm run build), versionado no git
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


def write_html(model, path, graph=None, grafo_estado=None, grafo_msg=None):
    """Retrato estático (abre por file://, sem servidor): status e grafo embutidos."""
    meta = {"modo": "retrato", "grafo_estado": grafo_estado or ("pronto" if graph else "ausente"),
            "grafo_msg": grafo_msg}
    return write_file_atomic(path, render_page(embed_json(model), embed_json(graph) if graph else "null", meta))


# ───────────────────────── grafo (vault_graph.py + networkx) ─────────────────────────

def build_graph_model(vault=None):
    """(modelo|None, estado, mensagem). networkx só é importado aqui: sem ele a aba Grafo mostra um aviso."""
    t0 = time.time()
    try:
        if HERE not in sys.path:
            sys.path.insert(0, HERE)
        import vault_graph
    except ImportError as e:
        return None, "indisponivel", (f"networkx não está disponível no python3 ({e}). "
                                      "Instale com: pip install networkx")
    G, broken, _adr = vault_graph.build(vault=vault or VAULT)
    m = vault_graph.graph_model(G, broken)
    m.update({"gerado_em": datetime.now(TZ).isoformat(timespec="seconds"), "tempo_s": round(time.time() - t0, 2),
              "vault": vault or VAULT, "memoria_dir": vault_graph.MEMORY_DIR})
    m["universo"] = build_universe_model(vault_graph, vault)
    return m, "pronto", None


def build_universe_model(vault_graph, vault=None):
    """Universo (página única /foco): o vault do Obsidian inteiro — todos os projetos —, com os grupos de cor do
    grafo nativo e a área por caminho. Com --vault numa cópia, a raiz é a pasta-mãe da cópia. Falha não derruba
    o grafo do projeto principal: a aba cai para ele."""
    try:
        t0 = time.time()
        raiz = os.path.dirname(vault or VAULT)
        G, broken, _adr = vault_graph.build(vault=raiz, universe=True, attachments=True, main=os.path.basename(vault or VAULT))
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




# ───────────────────────── modo ao vivo (serve) ─────────────────────────

HOT_EVERY = 2.0          # conjunto quente: specs, _INDEX, inbox, anotações, listagem de 02_Memory, HEADs
FULL_EVERY = 60.0        # varredura completa (mtime+tamanho de todos os .md)
DEBOUNCE_STATUS = 1.5    # s após a última mudança
DEBOUNCE_GRAPH = 10.0    # s de vault quieto antes de recalcular o grafo
STATIC_EVERY = 30.0      # retrato _status.html: no máximo 1 gravação a cada 30 s
KEEPALIVE = 15.0         # SSE
MEM_WATCH_S = 600.0      # ADR que nasceu/mudou há pouco: stat a cada varredura rápida por 10 min
MEM_TOP = 20             # e sempre os 20 ADRs de número mais alto (onde caem quase todas as criações e edições)
MEM_WATCH_MAX = 60       # teto do conjunto "nasceu/mudou há pouco" (mudança em massa por git não vira 1.500 stats)
GRAPH_WAIT_MAX = 90.0    # retrato: espera o 1º grafo até 90 s após subir antes de gravar sem ele
UNI_EVERY = 60.0         # outros projetos do vault: assinatura a cada 60 s
SKIP_DIRS = {"raw", ".obsidian", ".trash", "assets"}
GENERATED = {"_status.html", "_graph.html", "_status.md"}   # o que o próprio painel grava: nunca observado
COST_LOG_EVERY = 600.0   # registra o custo do observador no log a cada 10 min


def log(msg):
    print(f"[{datetime.now(TZ):%Y-%m-%d %H:%M:%S}] {msg}", file=sys.stderr, flush=True)


def affects_status(rel):
    """Mudança neste caminho (relativo ao vault) mexe no modelo de status?"""
    parts = rel.split("/")
    if len(parts) == 2 and parts[1].endswith(".md"):
        if parts[0] == "01_Specs":
            return parts[1] not in SPEC_EXCLUDE
        if parts[0] == "02_Memory":
            return parts[1].startswith("ADR-")
        if parts[0] == "04_Anotações":
            return True
    if len(parts) == 3 and parts[0] == "02_Memory" and parts[1] == "_inbox":
        return True
    return rel == "00_Context/_INDEX.md"


def _env_set(nome):
    return {x.strip().strip("/") for x in (os.environ.get(nome) or "").split(",") if x.strip()}


_EXCL_SUB, _EXCL_KEEP = _env_set("VAULT_PANEL_EXCLUDE"), _env_set("VAULT_PANEL_EXCLUDE_KEEP")


def affects_graph(rel):
    """Mesmo recorte do vault_graph.collect_files (sem raw/_inbox/assets; das subpastas excluídas, só os mantidos)."""
    if rel.startswith("memoria/"):
        return True
    parts = rel.split("/")
    if any(p in ("raw", "_inbox", "assets", ".obsidian", ".trash") for p in parts[:-1]):
        return False
    for sub in _EXCL_SUB:
        if rel.startswith(sub + "/"):
            return os.path.basename(rel) in _EXCL_KEEP
    return True


class VaultWatcher(threading.Thread):
    """Polling híbrido do vault (o WSL não recebe inotify do que o Windows grava em /mnt/c).

    A cada HOT_EVERY: stat dos .md de 01_Specs, _inbox e 04_Anotações, do _INDEX.md e da memória do
    agente; LISTAGEM de nomes de 02_Memory (ADR novo/removido) e stat dos ADRs "quentes" (os MEM_TOP de
    número mais alto + os que nasceram ou mudaram nos últimos MEM_WATCH_S — o Obsidian cria a nota vazia e
    ela é preenchida depois); HEAD do repo e do git do vault; virada do dia. A cada FULL_EVERY: mtime+tamanho
    de todos os .md (fora de raw/.obsidian/.trash/assets). `sigs` (caminho → (mtime_ns, tamanho)) é também a
    fonte de assinaturas do cache de leitura."""

    def __init__(self, vault, agent_mem, repos, on_change, stop):
        super().__init__(name="observador", daemon=True)
        self.vault, self.agent_mem, self.repos = vault, agent_mem, repos
        self.on_change, self.stop = on_change, stop
        self.sigs = {}
        self.hot_dirs = [os.path.join(vault, "01_Specs"), os.path.join(vault, "02_Memory", "_inbox"),
                         os.path.join(vault, "04_Anotações")] + ([agent_mem] if agent_mem else [])
        self.index_md = os.path.join(vault, "00_Context", "_INDEX.md")
        self.mem_dir = os.path.join(vault, "02_Memory")
        self.members = {d: set() for d in self.hot_dirs}
        self.mem_names = set()
        self.mem_top = set()       # caminhos dos MEM_TOP ADRs de número mais alto
        self.mem_watch = {}        # caminho -> monotonic até quando segue quente (nasceu/mudou há pouco)
        self.heads = {r: head_sig(r) for r in repos}
        self.today = datetime.now(TZ).date()
        self.cost = {"rapidas": 0, "rapidas_parede_s": 0.0, "rapidas_cpu_s": 0.0,
                     "completas": 0, "completas_parede_s": 0.0, "completas_cpu_s": 0.0,
                     "ultima_completa_s": None, "erros": 0}
        self._err_logged = set()

    def rel(self, path):
        if path.startswith(self.vault + os.sep):
            return path[len(self.vault) + 1:].replace(os.sep, "/")
        return "memoria/" + os.path.basename(path)

    def _err(self, where, e):
        self.cost["erros"] += 1
        if where not in self._err_logged:   # uma linha por origem (o Windows pode sumir por um tempo)
            self._err_logged.add(where)
            log(f"observador: falha em {where}: {type(e).__name__}: {e}")

    def _md_in(self, d, old=None):
        """.md diretamente em d. Erro numa entrada (symlink quebrado, arquivo apagado no meio da listagem)
        pula só aquela entrada — ou mantém a assinatura anterior (`old`) se o arquivo ainda existe."""
        out = {}
        with os.scandir(d) as it:
            for e in it:
                if not e.name.endswith(".md") or e.name in GENERATED:
                    continue
                try:
                    if not e.is_file():
                        continue
                    st = e.stat()
                except FileNotFoundError:
                    continue
                except OSError as ex:
                    self._err("entrada " + e.path, ex)
                    if old is not None and e.path in old:
                        out[e.path] = old[e.path]
                    continue
                out[e.path] = (st.st_mtime_ns, st.st_size)
        return out

    @staticmethod
    def _adr_n(name):
        m = re.match(r"ADR-0*(\d+)", name)
        return int(m.group(1)) if m else -1

    def _set_mem_names(self, names):
        self.mem_names = names
        top = sorted((n for n in names if n.startswith("ADR-")), key=self._adr_n, reverse=True)[:MEM_TOP]
        self.mem_top = {os.path.join(self.mem_dir, n) for n in top}

    def scan_full(self):
        """Tudo de novo. Erro numa entrada ou numa subpasta não derruba a passada: a entrada é pulada (ou
        mantém a assinatura anterior se o erro não for "não existe"). Só erro na RAIZ do vault aborta e mantém
        o mapa antigo (Windows fora do ar ≠ vault apagado)."""
        w, c = time.monotonic(), time.thread_time()
        old = self.sigs
        new, stack = {}, [self.vault]
        while stack:
            d = stack.pop()
            try:
                with os.scandir(d) as it:
                    entries = list(it)
            except OSError as e:
                if d == self.vault:
                    self._err("varredura completa", e)
                    return set()
                self._err("pasta " + d, e)
                if not isinstance(e, FileNotFoundError):   # pasta ainda existe mas não abriu: mantém o que havia
                    pre = d + os.sep
                    new.update({p: s for p, s in old.items() if p.startswith(pre)})
                continue
            for e in entries:
                try:
                    if e.is_dir(follow_symlinks=False):
                        if e.name not in SKIP_DIRS and not e.name.startswith("."):
                            stack.append(e.path)
                        continue
                    if not e.name.endswith(".md") or e.name in GENERATED:
                        continue
                    st = e.stat()
                except FileNotFoundError:     # symlink quebrado ou apagado no meio da varredura
                    continue
                except OSError as ex:
                    self._err("entrada " + e.path, ex)
                    if e.path in old:
                        new[e.path] = old[e.path]
                    continue
                new[e.path] = (st.st_mtime_ns, st.st_size)
        if self.agent_mem:
            try:
                if os.path.isdir(self.agent_mem):
                    new.update(self._md_in(self.agent_mem, old))
            except OSError as e:
                self._err(self.agent_mem, e)
                new.update({p: s for p, s in old.items() if os.path.dirname(p) == self.agent_mem})
        changed = {p for p in new.keys() | old.keys() if new.get(p) != old.get(p)}
        self.sigs = new
        for d in self.hot_dirs:
            self.members[d] = {p for p in new if os.path.dirname(p) == d}
        mem = {p: s for p, s in new.items() if os.path.dirname(p) == self.mem_dir}
        self._set_mem_names({os.path.basename(p) for p in mem})
        # ADR mexido há pouco (pela data do arquivo) ou que acabou de mudar: segue no stat rápido por 10 min
        agora, lim = time.monotonic(), time.time() - MEM_WATCH_S
        for p, s in mem.items():
            if s[0] / 1e9 >= lim or (old and p in changed):
                self.mem_watch[p] = max(self.mem_watch.get(p, 0.0), agora + MEM_WATCH_S)
        vivos = [p for p, t in self.mem_watch.items() if p in mem and t > agora]
        if len(vivos) > MEM_WATCH_MAX:   # mudança em massa (git): só os mais recentes pela data do arquivo
            vivos = sorted(vivos, key=lambda p: mem[p][0], reverse=True)[:MEM_WATCH_MAX]
        self.mem_watch = {p: self.mem_watch[p] for p in vivos}
        self.cost["completas"] += 1
        self.cost["completas_parede_s"] += time.monotonic() - w
        self.cost["completas_cpu_s"] += time.thread_time() - c
        self.cost["ultima_completa_s"] = round(time.monotonic() - w, 3)
        return {self.rel(p) for p in changed}

    def scan_hot(self):
        w, c = time.monotonic(), time.thread_time()
        sigs, changed = self.sigs, set()
        for d in self.hot_dirs:
            try:
                new = self._md_in(d, sigs) if os.path.isdir(d) else {}
            except OSError as e:
                self._err(d, e)
                continue
            for p in self.members[d] - new.keys():
                sigs.pop(p, None)
                changed.add(p)
            for p, sg in new.items():
                if sigs.get(p) != sg:
                    sigs[p] = sg
                    changed.add(p)
            self.members[d] = set(new)
        try:
            st = os.stat(self.index_md)
            sg = (st.st_mtime_ns, st.st_size)
        except OSError:
            sg = None
        if sigs.get(self.index_md) != sg:
            if sg is None:
                sigs.pop(self.index_md, None)
            else:
                sigs[self.index_md] = sg
            changed.add(self.index_md)
        # 02_Memory: a LISTAGEM de nomes (ADR novo/removido) + stat só dos ADRs quentes; o conteúdo dos demais
        # entra na varredura completa
        try:
            names = {n for n in os.listdir(self.mem_dir) if n.endswith(".md") and n not in GENERATED}
        except OSError as e:
            self._err(self.mem_dir, e)
            names = self.mem_names
        agora = time.monotonic()
        for n in self.mem_names - names:
            p = os.path.join(self.mem_dir, n)
            sigs.pop(p, None)
            self.mem_watch.pop(p, None)
            changed.add(p)
        novos = names - self.mem_names
        for n in novos:   # nasceu agora: quase sempre vazio (Obsidian) — fica quente por 10 min
            self.mem_watch[os.path.join(self.mem_dir, n)] = agora + MEM_WATCH_S
        if names != self.mem_names:
            self._set_mem_names(names)
        self.mem_watch = {p: t for p, t in self.mem_watch.items() if t > agora}
        for p in self.mem_top | self.mem_watch.keys():
            try:
                st = os.stat(p)
                sg = (st.st_mtime_ns, st.st_size)
            except FileNotFoundError:   # renomeado/apagado entre a listagem e o stat: a próxima listagem decide
                continue
            except OSError as e:
                self._err("ADR " + p, e)
                continue
            if sigs.get(p) != sg:
                sigs[p] = sg
                changed.add(p)
                if p in self.mem_watch or p not in self.mem_top:
                    self.mem_watch[p] = agora + MEM_WATCH_S   # sendo editado: estende a janela
        self.cost["rapidas"] += 1
        self.cost["rapidas_parede_s"] += time.monotonic() - w
        self.cost["rapidas_cpu_s"] += time.thread_time() - c
        return {self.rel(p) for p in changed}

    def scan_meta(self):
        out = set()
        for r in self.repos:
            h = head_sig(r)
            if h != self.heads.get(r):
                self.heads[r] = h
                out.add("<git>")
        today = datetime.now(TZ).date()
        if today != self.today:
            self.today = today
            out.add("<dia>")
        return out

    def run(self):
        next_hot = time.monotonic() + HOT_EVERY
        next_full = time.monotonic() + FULL_EVERY
        while not self.stop.is_set():
            now = time.monotonic()
            changed = set()
            try:
                if now >= next_full:
                    changed |= self.scan_full()
                    next_full, next_hot = now + FULL_EVERY, now + HOT_EVERY
                elif now >= next_hot:
                    changed |= self.scan_hot()
                    next_hot = now + HOT_EVERY
                changed |= self.scan_meta()
                if changed:
                    self.on_change(changed)
            except Exception as e:  # noqa: BLE001 — o observador nunca morre
                self._err("laço", e)
                traceback.print_exc()
            self.stop.wait(max(0.05, min(next_hot, next_full) - time.monotonic()))


class DebouncedJob(threading.Thread):
    """Roda `fn(motivos)` quando passaram `quiet` s desde o último poke(); pokes durante a execução
    geram uma nova rodada ao terminar."""

    def __init__(self, name, quiet, fn, stop):
        super().__init__(name=name, daemon=True)
        self.quiet, self.fn, self.stop = quiet, fn, stop
        self.cv = threading.Condition()
        self.pending, self.last, self.reasons = False, 0.0, set()

    def poke(self, reasons=(), immediate=False):
        with self.cv:
            self.pending = True
            self.last = time.monotonic() - (self.quiet if immediate else 0)
            self.reasons |= set(reasons)
            self.cv.notify_all()

    def run(self):
        while not self.stop.is_set():
            with self.cv:
                while not self.pending and not self.stop.is_set():
                    self.cv.wait(1.0)
                while not self.stop.is_set():
                    remaining = self.last + self.quiet - time.monotonic()
                    if remaining <= 0:
                        break
                    self.cv.wait(remaining)
                if self.stop.is_set():
                    return
                self.pending, reasons, self.reasons = False, self.reasons, set()
            try:
                self.fn(reasons)
            except Exception:  # noqa: BLE001
                log(f"{self.name}: falhou")
                traceback.print_exc()


def _fingerprint(model, volatile):
    """Impressão digital do modelo sem os campos voláteis (hora, tempo, versão): reconstrução que não mudou
    nada não vira versão nova nem evento."""
    saved = {k: model.pop(k) for k in volatile if k in model}
    body = json.dumps(model, ensure_ascii=False, separators=(",", ":"))
    model.update(saved)
    return hashlib.sha1(_u8(body)).hexdigest()


class LiveState:
    """Estado compartilhado entre o observador, os reconstrutores e as conexões HTTP."""

    def __init__(self, html_path, no_history, write_static, graph_expected=True):
        self.lock = threading.Lock()
        self.write_lock = threading.Lock()   # uma gravação do retrato por vez (timer × desligamento)
        self.instancia = secrets.token_hex(4)
        self.iniciado = time.time()
        self.iniciado_mono = time.monotonic()
        self.html_path, self.no_history, self.write_static = html_path, no_history, write_static
        self.graph_expected = graph_expected
        self.ready = threading.Event()
        self.stopping = False
        self.status_model = None
        self.status_json = b""
        self.status_embed = "null"
        self.status_fp = None
        self.vs = 0
        self.status_ultimo_s = None
        self.status_erro, self.status_erro_em = None, None
        self.graph_json = None
        self.graph_model = None   # o dict do último grafo publicado (base do /context.md)
        self._ctx = (None, None)  # (modelo, vault_context.Grafo) em cache
        self.graph_embed = "null"
        self.graph_fp = None
        self.vg = 0
        self.graph_gerado_em = None
        self.graph_ultimo_s = None
        self.grafo_estado, self.grafo_msg = "recalculando", None
        self.subs = set()
        self.page_cache = (None, b"")
        self.last_static = 0.0
        self.static_timer = None
        self.static_gen = 0          # timer antigo (substituído/cancelado) que dispara mesmo assim não grava
        self.static_deferral = False  # o timer atual só espera o 1º grafo (a publicação do grafo o substitui)
        self.cpu_samples = [(time.monotonic(), time.process_time())]

    # ── assinantes SSE: um Event por conexão; o laço da conexão sempre envia o estado MAIS RECENTE
    def payload(self):
        with self.lock:
            return {"instancia": self.instancia, "versao_status": self.vs, "versao_grafo": self.vg,
                    "grafo_estado": self.grafo_estado, "grafo_msg": self.grafo_msg,
                    "gerado_em": self.status_model["gerado_em"] if self.status_model else None,
                    "grafo_gerado_em": self.graph_gerado_em,
                    "status_erro": self.status_erro, "status_erro_em": self.status_erro_em}

    def subscribe(self):
        ev = threading.Event()
        with self.lock:
            self.subs.add(ev)
        return ev

    def unsubscribe(self, ev):
        with self.lock:
            self.subs.discard(ev)

    def broadcast(self):
        with self.lock:
            subs = list(self.subs)
        for ev in subs:
            ev.set()

    def set_graph_state(self, estado, msg=None):
        with self.lock:
            if (self.grafo_estado, self.grafo_msg) == (estado, msg):
                return
            self.grafo_estado, self.grafo_msg = estado, msg
            solta = estado in ("erro", "indisponivel") and self.static_deferral
        self.broadcast()
        if solta:   # o 1º grafo falhou: o retrato que esperava por ele grava agora (sem grafo)
            self.schedule_static()

    def set_status_error(self, msg):
        """msg=None limpa. Falha na reconstrução do status aparece no indicador e na /healthz."""
        with self.lock:
            if msg == self.status_erro:
                return
            self.status_erro = msg
            self.status_erro_em = datetime.now(TZ).isoformat(timespec="seconds") if msg else None
        self.broadcast()

    # ── publicação
    def publish_status(self, model, tempo):
        fp = _fingerprint(model, ("gerado_em", "tempo_s", "versao", "instancia"))
        with self.lock:
            self.status_ultimo_s = tempo
            if fp == self.status_fp:
                return False
            vs = self.vs + 1
            model["versao"], model["instancia"] = vs, self.instancia
            raw = json.dumps(model, ensure_ascii=False, separators=(",", ":"))
            body = _u8(raw)
            self.vs = vs
            self.status_model, self.status_fp, self.status_embed = model, fp, escape_embed(raw)
            self.status_json = body
        self.ready.set()
        self.broadcast()
        self.schedule_static()
        return True

    def contexto(self):
        """vault_context.Grafo do grafo publicado (o universo, quando há; senão o do projeto), em cache por versão."""
        with self.lock:
            gm = self.graph_model
            cm, cg = self._ctx
        if gm is None:
            return None
        if cm is gm:
            return cg
        if HERE not in sys.path:
            sys.path.insert(0, HERE)
        import vault_context
        um = gm.get("universo") or gm
        raiz = um.get("raiz") if um is not gm else (gm.get("vault") or VAULT)
        g = vault_context.Grafo(um, raiz or VAULT, um.get("memoria_dir") or gm.get("memoria_dir") or "")
        with self.lock:
            self._ctx = (gm, g)
        return g

    def publish_graph(self, gm, tempo):
        fp = _fingerprint(gm, ("gerado_em", "tempo_s", "versao", "instancia"))
        with self.lock:
            self.graph_ultimo_s = tempo
            changed = fp != self.graph_fp
            if changed:
                vg = self.vg + 1
                gm["versao"], gm["instancia"] = vg, self.instancia
                raw = json.dumps(gm, ensure_ascii=False, separators=(",", ":"))
                body = _u8(raw)
                self.vg = vg
                self.graph_fp, self.graph_embed = fp, escape_embed(raw)
                self.graph_json = body
                self.graph_model = gm
                self.graph_gerado_em = gm["gerado_em"]
            self.grafo_estado, self.grafo_msg = "pronto", None
            solta = self.static_deferral
        self.broadcast()
        if changed or solta:
            self.schedule_static()
        return changed

    def page(self):
        with self.lock:
            key = (self.vs, self.vg, self.grafo_estado, self.grafo_msg)
            if self.page_cache[0] == key:
                return self.page_cache[1]
            meta = {"modo": "ao-vivo", "instancia": self.instancia, "grafo_estado": self.grafo_estado,
                    "grafo_msg": self.grafo_msg}
            status_embed, graph_embed = self.status_embed, self.graph_embed
        body = _u8(render_page(status_embed, graph_embed, meta))
        with self.lock:
            self.page_cache = (key, body)
        return body

    # ── retrato estático: no máximo 1 gravação a cada STATIC_EVERY
    def _arm(self, delay, deferral):
        """Com self.lock: (re)arma o timer do retrato."""
        if self.static_timer is not None:
            self.static_timer.cancel()
        self.static_gen += 1
        t = threading.Timer(delay, self._write_static, args=(self.static_gen,))
        t.daemon = True
        self.static_timer, self.static_deferral = t, deferral
        return t

    def schedule_static(self):
        if not self.write_static:
            return
        with self.lock:
            if self.stopping or (self.static_timer is not None and not self.static_deferral):
                return
            t = self._arm(max(0.0, self.last_static + STATIC_EVERY - time.monotonic()), False)
        t.start()

    def _waiting_first_graph(self):
        """Com self.lock: o retrato ainda deve esperar o 1º grafo? (quanto falta, em s; 0 = não espera)"""
        if not self.graph_expected or self.graph_json is not None or self.grafo_estado not in ("recalculando", "pendente"):
            return 0.0
        return max(0.0, self.iniciado_mono + GRAPH_WAIT_MAX - time.monotonic())

    def _write_static(self, gen=None, final=False):
        """Grava o retrato. Na subida, espera o 1º grafo (até GRAPH_WAIT_MAX) para não trocar um retrato que
        tem grafo por um sem. final=True: gravação síncrona do desligamento (a pendente, sem janela de 30 s)."""
        with self.write_lock:
            with self.lock:
                if gen is not None:
                    if gen != self.static_gen:        # timer substituído/cancelado
                        return
                    self.static_timer, self.static_deferral = None, False
                if self.status_embed == "null" or (self.stopping and not final):
                    return
                falta = self._waiting_first_graph()
                if falta > 0:
                    if final:
                        log("retrato não regravado no desligamento: o 1º grafo ainda estava em montagem "
                            "(fica o retrato anterior)")
                        return
                    t = self._arm(falta, True)       # a publicação do grafo antecipa (schedule_static)
                    t.start()
                    return
                self.last_static = time.monotonic()
                meta = {"modo": "retrato", "grafo_estado": "pronto" if self.graph_json else self.grafo_estado,
                        "grafo_msg": None if self.graph_json else self.grafo_msg}
                status_embed, graph_embed = self.status_embed, self.graph_embed
            try:
                t0 = time.time()
                size = write_file_atomic(self.html_path, render_page(status_embed, graph_embed, meta))
                log(f"retrato regravado{' (desligamento)' if final else ''}: {self.html_path} "
                    f"({size // 1024} KB, {time.time() - t0:.2f} s)")
            except OSError as e:
                log(f"retrato: falha ao gravar {self.html_path}: {e}")

    def flush_static(self):
        """Desligamento: a gravação agendada (dentro da janela de 30 s) sai agora, em vez de ser perdida."""
        with self.lock:
            pend = self.static_timer is not None
            if pend:
                self.static_timer.cancel()
                self.static_gen += 1
                self.static_timer, self.static_deferral = None, False
        if pend:
            self._write_static(final=True)
        else:   # espera uma gravação que esteja no meio (timer já disparado)
            with self.write_lock:
                pass

    def cpu_pct(self, window=60.0):
        """CPU do processo (todas as threads) na janela mais recente de amostras, em % de 1 núcleo."""
        now, cpu = time.monotonic(), time.process_time()
        with self.lock:
            self.cpu_samples.append((now, cpu))
            self.cpu_samples = [x for x in self.cpu_samples if now - x[0] <= max(window, 600.0)] or [(now, cpu)]
            base = next((x for x in self.cpu_samples if now - x[0] <= window), self.cpu_samples[0])
        dt = now - base[0]
        return round(100.0 * (cpu - base[1]) / dt, 2) if dt > 0.5 else None


def _make_handler(state, watcher, port):
    allowed_hosts = {"localhost", "127.0.0.1", "[::1]"}

    class Handler(BaseHTTPRequestHandler):
        server_version = "vault-panel/1"

        def log_message(self, fmt, *args):   # sem uma linha por requisição no log
            pass

        def _host_ok(self):
            """Só aceita Host local (protege de DNS rebinding: outro site não lê o vault pelo navegador)."""
            host = (self.headers.get("Host") or "").strip().lower()
            name = host.split("]")[0] + "]" if host.startswith("[") else host.rsplit(":", 1)[0]
            return name in allowed_hosts

        def _send(self, code, body, ctype, extra=None):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _json(self, code, obj):
            self._send(code, _u8(json.dumps(obj, ensure_ascii=False)), "application/json; charset=utf-8")

        def do_HEAD(self):
            self.do_GET()

        def do_GET(self):
            if not self._host_ok():
                return self._send(403, b"host nao permitido\n", "text/plain; charset=utf-8")
            path = urlsplit(self.path).path
            try:
                if path in ("/", "/index.html", "/foco", "/foco/", "/completo", "/completo/"):
                    fim = time.monotonic() + 90
                    while not state.ready.wait(0.5):
                        with state.lock:
                            erro = state.status_erro
                        if erro or state.stopping or time.monotonic() >= fim:
                            msg = ("o painel não conseguiu montar o primeiro modelo: " + erro +
                                   f" — veja o log ({LANCADOR} status)\n") if erro else \
                                "o painel ainda está montando o primeiro modelo; recarregue em instantes\n"
                            return self._send(503, _u8(msg), "text/plain; charset=utf-8", {"Retry-After": "3"})
                    csp = ("default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; "
                           "style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; "
                           "font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
                    return self._send(200, state.page(), "text/html; charset=utf-8", {"Content-Security-Policy": csp})
                if path == "/data.json":
                    proj = (parse_qs(urlsplit(self.path).query).get("projeto") or [""])[0]
                    if proj and proj != os.path.basename(_BASE[0] or VAULT):
                        try:
                            body = project_json(proj)
                        except Exception as e:  # noqa: BLE001
                            traceback.print_exc()
                            return self._json(500, {"estado": "erro", "mensagem": f"{type(e).__name__}: {e}"})
                        if body is None:
                            return self._json(404, {"estado": "erro", "mensagem": "projeto desconhecido"})
                        return self._send(200, body, "application/json; charset=utf-8")
                    if not state.ready.is_set():
                        with state.lock:
                            erro = state.status_erro
                        return self._json(503, {"estado": "erro" if erro else "iniciando", "mensagem": erro})
                    with state.lock:
                        body = state.status_json
                    return self._send(200, body, "application/json; charset=utf-8")
                if path == "/graph.json":
                    with state.lock:
                        body, est, msg = state.graph_json, state.grafo_estado, state.grafo_msg
                    if body is None:
                        return self._json(503, {"estado": est, "mensagem": msg})
                    return self._send(200, body, "application/json; charset=utf-8", {"X-Grafo-Estado": est})
                if path == "/context.md":
                    q = parse_qs(urlsplit(self.path).query)
                    arg = lambda k, d: (q.get(k) or [d])[0]   # noqa: E731
                    try:
                        saltos = max(1, min(3, int(arg("saltos", "1"))))
                        limite = max(500, min(200000, int(arg("tokens", "8000"))))
                    except ValueError:
                        return self._send(400, b"saltos e tokens sao numeros\n", "text/plain; charset=utf-8")
                    g = state.contexto()
                    if g is None:
                        return self._send(503, b"o grafo ainda esta montando\n", "text/plain; charset=utf-8", {"Retry-After": "3"})
                    md = g.pacote(arg("id", ""), saltos=saltos, max_tokens=limite, citacoes=arg("citacoes", "1") != "0",
                                  agora=datetime.now(TZ))
                    if md is None:
                        return self._send(404, b"doc fora do grafo\n", "text/plain; charset=utf-8")
                    return self._send(200, _u8(md), "text/markdown; charset=utf-8")
                if path == "/events":
                    if self.command == "HEAD":
                        return self._send(200, b"", "text/event-stream; charset=utf-8")
                    return self._events()
                if path == "/healthz":
                    return self._json(200, self._health())
                return self._send(404, b"nao encontrado\n", "text/plain; charset=utf-8")
            except (BrokenPipeError, ConnectionResetError):
                pass

        def _health(self):
            p = state.payload()
            c = watcher.cost
            avg = lambda tot, n: round(1000 * tot / n, 1) if n else None   # noqa: E731
            return {"ok": True, "pid": os.getpid(), "porta": port, "vault": VAULT, **p,
                    "pronto": state.ready.is_set(), "uptime_s": round(time.time() - state.iniciado),
                    "status_rebuild_s": state.status_ultimo_s, "grafo_rebuild_s": state.graph_ultimo_s,
                    "cpu_processo_s": round(time.process_time(), 2), "cpu_pct_60s": state.cpu_pct(60.0),
                    "observador": {"arquivos": len(watcher.sigs), "rapidas": c["rapidas"],
                                   "rapida_parede_ms": avg(c["rapidas_parede_s"], c["rapidas"]),
                                   "rapida_cpu_ms": avg(c["rapidas_cpu_s"], c["rapidas"]),
                                   "completas": c["completas"],
                                   "completa_parede_ms": avg(c["completas_parede_s"], c["completas"]),
                                   "completa_cpu_ms": avg(c["completas_cpu_s"], c["completas"]),
                                   "erros": c["erros"]}}

        def _events(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            sub = state.subscribe()
            try:
                self.wfile.write(b"retry: 3000\n\n")
                last = None
                while not state.stopping:
                    p = state.payload()
                    if p != last:
                        self.wfile.write(b"event: versao\ndata: " + _u8(json.dumps(p, ensure_ascii=False)) + b"\n\n")
                        self.wfile.flush()
                        last = p
                    if sub.wait(KEEPALIVE):
                        sub.clear()
                        continue
                    if state.stopping:
                        break
                    self.wfile.write(b"event: ping\ndata: {\"t\":" + str(int(time.time())).encode() + b"}\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                state.unsubscribe(sub)

    return Handler


def serve(a):
    no_history = a.no_history
    html_path = a.html or os.path.join(VAULT, "_status.html")
    stop = threading.Event()
    state = LiveState(html_path, no_history, write_static=not a.no_static)
    agent_mem = None
    try:   # a memória do agente entra no grafo (vault_graph.MEMORY_DIR); sem networkx, fica de fora
        if HERE not in sys.path:
            sys.path.insert(0, HERE)
        import vault_graph
        agent_mem = vault_graph.MEMORY_DIR if os.path.isdir(vault_graph.MEMORY_DIR) else None
        graph_ok = True
    except ImportError as e:
        graph_ok = False
        state.grafo_estado = "indisponivel"
        state.grafo_msg = f"networkx não está disponível no python3 ({e}). Instale com: pip install networkx"
    state.graph_expected = graph_ok

    global _CACHE
    _CACHE = _LiveCache()
    watcher = VaultWatcher(VAULT, agent_mem, (REPO, VAULT_ROOT), on_change=lambda ch: on_change(ch), stop=stop)
    # o cache de leitura do grafo usa as assinaturas que a varredura já tem (sem stat de novo pela ponte /mnt/c)
    if graph_ok:
        vault_graph.registrar_fonte_de_assinaturas(lambda p: watcher.sigs.get(p))
    try:
        httpd = ThreadingHTTPServer(("127.0.0.1", a.port), _make_handler(state, watcher, a.port))
    except OSError as e:
        print(f"vault_status serve: não consegui abrir 127.0.0.1:{a.port} ({e}). Já está no ar? "
              f"Veja {LANCADOR} status", file=sys.stderr)
        return 1
    httpd.daemon_threads = True
    _BASE[0] = VAULT
    log(f"painel ao vivo em http://localhost:{a.port}  · vault {VAULT} · pid {os.getpid()}")

    def rebuild_status(reasons):
        t0 = time.time()
        motivo = ", ".join(sorted(reasons)[:4]) + (f" (+{len(reasons) - 4})" if len(reasons) > 4 else "")
        try:
            _CACHE.sigs = watcher.sigs
            _CACHE.heads = dict(watcher.heads)
            with MODEL_LOCK:
                model = build_model(no_history)
            _CACHE.prune()
            tempo = round(time.time() - t0, 2)
            mudou = state.publish_status(model, tempo)
        except Exception as e:  # noqa: BLE001 — aparece no indicador e na /healthz; a próxima mudança tenta de novo
            traceback.print_exc()
            state.set_status_error(f"{type(e).__name__}: {e}")
            log(f"status: falhou — {type(e).__name__}: {e}" + (f" — {motivo}" if motivo else ""))
            return
        state.set_status_error(None)
        log(f"status {'v' + str(state.vs) if mudou else 'sem mudança'} em {tempo:.2f} s"
            + (f" — {motivo}" if motivo else ""))

    def rebuild_graph(reasons):
        state.set_graph_state("recalculando")
        t0 = time.time()
        try:
            gm, estado, msg = build_graph_safe(VAULT)
            tempo = round(time.time() - t0, 2)
            if gm is None:
                state.set_graph_state(estado, msg)
                log(f"grafo: {estado} — {msg}")
                return
            mudou = state.publish_graph(gm, tempo)
        except Exception as e:  # noqa: BLE001 — nunca fica preso em "recalculando"
            traceback.print_exc()
            state.set_graph_state("erro", f"{type(e).__name__}: {e}")
            log(f"grafo: erro ao publicar — {type(e).__name__}: {e}")
            return
        log(f"grafo {'v' + str(state.vg) if mudou else 'sem mudança'} em {tempo:.2f} s "
            f"({len(gm['nos'])} nós, {len(gm['arestas'])} arestas)")

    status_job = DebouncedJob("status", DEBOUNCE_STATUS, rebuild_status, stop)
    graph_job = DebouncedJob("grafo", DEBOUNCE_GRAPH, rebuild_graph, stop)

    def universe_watch():
        """Outros projetos do vault: assinatura mtime+tamanho a cada UNI_EVERY;
        mudou → reconstrói o grafo (o universo vai junto). O projeto principal fica com o VaultWatcher."""
        raiz, principal = os.path.dirname(VAULT), os.path.basename(VAULT)
        excl = {"raw", "_inbox", "assets", ".obsidian", ".trash", ".git"}
        sigs_uni = [{}]   # assinatura de cada .md dos outros projetos na última passada: fonte do cache de leitura
        vault_graph.registrar_fonte_de_assinaturas(lambda p: sigs_uni[0].get(p))

        def assinatura():
            h, sigs = 0, {}
            for root, dirs, names in os.walk(raiz):
                if root == raiz:
                    dirs[:] = [d for d in dirs if d != principal and d not in excl]
                else:
                    dirs[:] = [d for d in dirs if d not in excl]
                for n in names:
                    if n.endswith(".md"):
                        f = os.path.join(root, n)
                        try:
                            st = os.stat(f)
                        except OSError:
                            continue
                        sigs[f] = (st.st_mtime_ns, st.st_size)
                        h = hash((h, root, n, st.st_mtime_ns, st.st_size))
            sigs_uni[0] = sigs
            return h

        ultima = None
        while not stop.wait(0 if ultima is None else UNI_EVERY):
            try:
                a = assinatura()
            except Exception:  # noqa: BLE001
                continue
            if ultima is not None and a != ultima:
                with state.lock:
                    pronto = state.grafo_estado in ("pronto", "erro")
                if pronto:
                    state.set_graph_state("pendente")
                graph_job.poke({"<universo>"})
                log("universo: mudança em outro projeto do vault")
            ultima = a

    if graph_ok:
        threading.Thread(target=universe_watch, name="universo", daemon=True).start()

    def on_change(changed):
        st = any(r in ("<git>", "<dia>") or affects_status(r) for r in changed)
        gr = graph_ok and any(affects_graph(r) for r in changed if not r.startswith("<"))
        if st:
            status_job.poke(changed)
        if gr:
            with state.lock:
                pronto = state.grafo_estado in ("pronto", "erro")
            if pronto:
                state.set_graph_state("pendente")
            graph_job.poke(changed)

    def shutdown(signum, _frame):
        if state.stopping:
            return
        log(f"sinal {signum}: encerrando")
        state.stopping = True
        stop.set()
        state.broadcast()
        threading.Thread(target=httpd.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)

    threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.5}, name="http", daemon=True).start()
    watcher.scan_full()   # mapa inicial (≈0,5 s) antes da 1ª reconstrução: o cache lê as assinaturas dali
    log(f"observador: {len(watcher.sigs)} arquivos .md (varredura completa em {watcher.cost['ultima_completa_s']} s)")
    status_job.start()
    status_job.poke({"<inicio>"}, immediate=True)
    if graph_ok:
        graph_job.start()
        graph_job.poke({"<inicio>"}, immediate=True)
    watcher.start()

    last_cost = time.monotonic()
    while not stop.wait(10.0):
        state.cpu_pct(60.0)   # amostra para a janela de CPU
        if time.monotonic() - last_cost >= COST_LOG_EVERY:
            last_cost = time.monotonic()
            c = watcher.cost
            r, f = max(1, c["rapidas"]), max(1, c["completas"])
            log(f"custo do observador: {c['rapidas']} varreduras rápidas (média {1000 * c['rapidas_parede_s'] / r:.0f} ms"
                f" de parede, {1000 * c['rapidas_cpu_s'] / r:.1f} ms de CPU), {c['completas']} completas (média"
                f" {1000 * c['completas_parede_s'] / f:.0f} ms, {1000 * c['completas_cpu_s'] / f:.0f} ms de CPU);"
                f" CPU do processo na última janela: {state.cpu_pct(600.0)}%")
    state.flush_static()   # a gravação do retrato agendada na janela de 30 s não se perde
    time.sleep(0.2)
    httpd.server_close()   # libera a porta já (um restart logo em seguida não esbarra no socket antigo)
    log("encerrado")
    return 0


def main():
    for f in (sys.stdout, sys.stderr):   # log em UTF-8 também no Windows (lá o padrão de um pipe é o código de página)
        f.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="AI Second Brain: painel ao vivo de um vault do Obsidian (specs, ADRs, anotações e grafo).")
    ap.add_argument("modo", nargs="?", choices=("serve",), help="serve = painel ao vivo em http://localhost:PORTA")
    ap.add_argument("--vault", help="pasta do vault (padrão: " + VAULT + ")")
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
    if not (os.path.isdir(os.path.join(VAULT, "01_Specs")) or os.path.isdir(os.path.join(VAULT, "02_Memory"))):
        ap.error(f"{VAULT}: não parece a pasta de um projeto do vault (sem 01_Specs/ nem 02_Memory/). "
                 "Aponte o projeto principal com --vault ou VAULT_PANEL_VAULT (ver local.env.example).")
    if a.modo == "serve":
        sys.exit(serve(a))
    html = a.html or os.path.join(VAULT, "_status.html")
    t0 = time.time()
    graph, gstate, gmsg, tgraph = None, "ausente", None, None
    if a.no_graph:
        model = build_model(a.no_history)
    else:   # o grafo (I/O no /mnt/c + networkx) roda em paralelo com o status
        box = {}

        def _g():
            tg = time.time()
            box["r"] = build_graph_safe(VAULT)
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
