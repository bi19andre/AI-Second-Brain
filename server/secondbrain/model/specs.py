"""Specs: coleta (arquivo, _INDEX e série do git) e modelo por spec."""
from __future__ import annotations

import os
import re
from collections import Counter
from datetime import date

from .. import config
from ..config import REPO, REPO_VAULT, VAULT_ROOT
from ..history import first_appearance, git_cat_blobs, git_log_files
from ..parsers import RE_NAME_DATE, RE_PCT, RE_YM, _fold, _iso, _mk_date, _mtime_date, bracket_tag, norm_spec_status, parse_spec_cached
from ..vaultio import _isfile, _read


SPEC_EXCLUDE = {"_template.md"}
# só estes status "andam": estudo, guia e implementada não contam como parados
STATUS_QUE_PARAM = ("rascunho", "aprovada", "em-desenvolvimento", "desconhecido")
PARADA_DIAS = 30
LIGACAO_AMPLA = 5      # nota/ADR que cita ≥ 5 specs é referência ampla (auditoria, índice): liga, mas não é atividade
LINHA_EM_MASSA = 5     # linha idêntica mexida em ≥ 5 specs no mesmo commit = edição mecânica em lote


def parse_index():
    """{slug: {tag, status, pct, secao, aliases}} — linhas da seção "## Specs" do _INDEX.
    aliases = nomes antigos citados na linha como "(era `x`, antes `y`)"."""
    out = {}
    in_specs, sub = False, "specs"
    for ln in _read(config.INDEX_MD).splitlines():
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
    files = sorted(f for f in os.listdir(config.SPECS_DIR)
                   if f.endswith(".md") and f not in SPEC_EXCLUDE
                   and _isfile(os.path.join(config.SPECS_DIR, f)))
    index = parse_index()
    specs = {}
    for f in files:
        slug = f[:-3]
        path = os.path.join(config.SPECS_DIR, f)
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
    vcommits = git_log_files(VAULT_ROOT, os.path.basename(config.VAULT) + "/01_Specs/")
    stats["commits_specs_vault"] = len(vcommits)
    vfirst = first_appearance(vcommits, os.path.basename(config.VAULT) + "/01_Specs/", lambda n: n.endswith(".md"))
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
