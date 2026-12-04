"""Leitura de texto dos docs: frontmatter, título, status, checkboxes, citações de ADR."""
from __future__ import annotations

import os
import re
import unicodedata
from datetime import date, datetime

from . import config
from .config import TZ
from .vaultio import _sig_of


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


FAIXA_ADR_MAX = 50     # "ADR-0010..0015" expande até 50 números
ADR_STATUSES = ("aceito", "substituído", "revertido", "proposto", "outro", "arquivado")


def _fold(s):
    """minúsculo e sem acento — para comparar rótulos escritos de jeitos diferentes."""
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def _iso(d):
    return d.isoformat() if d else None


def _mtime_date(path):
    if config.LIVE_CACHE is not None:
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
    c = config.LIVE_CACHE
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
