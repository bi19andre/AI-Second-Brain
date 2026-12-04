"""ADRs: coleta e módulos (com os sinônimos do local.modules.json)."""
from __future__ import annotations

import glob
import json
import os
import re
from collections import Counter, defaultdict

from .. import config
from ..config import HERE
from ..parsers import RE_ADR_DATE, RE_ADR_MODULE, RE_STATUS_LINE, RE_YM, _fold, _iso, _mk_date, first_h1, norm_adr_status, split_frontmatter, status_token
from ..vaultio import _read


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


# ───────────────────────── ADRs ─────────────────────────

def collect_adrs():
    adrs = []
    for path in sorted(glob.glob(os.path.join(config.MEMORY_DIR, "ADR-*.md"))):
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
