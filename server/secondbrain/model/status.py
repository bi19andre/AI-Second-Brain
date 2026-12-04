"""Modelo do painel (/data.json) e o de outros projetos do vault, sob demanda."""
from __future__ import annotations

import json
import os
import threading
import time
from collections import Counter
from datetime import date, datetime

from .. import config
from ..config import REPO, REPO_VAULT, TZ, VAULT_ROOT, set_vault
from ..history import GIT_ERRORS
from ..model.adrs import collect_adrs
from ..model.notes import collect_notes
from ..model.specs import LIGACAO_AMPLA, LINHA_EM_MASSA, PARADA_DIAS, STATUS_QUE_PARAM, build_spec_models, collect_specs
from ..obsidian import obsidian_path
from ..parsers import cited_adr_numbers, cites_slug, slug_regex
from ..vaultio import vault_projects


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
        "projeto": os.path.basename(config.VAULT), "projetos": vault_projects(os.path.dirname(config.VAULT)),
        "fontes": {"vault": config.VAULT, "index": config.INDEX_MD, "repo": REPO, "obsidian_base": obsidian_path(config.VAULT),
                   "historico_specs": f"{REPO}:{REPO_VAULT}/01_Specs/",
                   "historico_vault": f"{VAULT_ROOT}:{os.path.basename(config.VAULT)}/01_Specs/",
                   "inbox_git": f"{REPO}:{REPO_VAULT}/02_Memory/_inbox/"},
        "resumo": resumo, "specs": specs, "adrs": adrs, "notas": notes,
    }


# ── outros projetos (título = seletor): mesmo modelo, montado sob demanda, sem histórico git (a cópia do vault no repo
#    é só a do projeto principal). build_model lê os caminhos do config (config.VAULT…): uma montagem por vez, com a trava ──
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
    root = os.path.dirname(_BASE[0] or config.VAULT)
    if name not in vault_projects(root):
        return None
    pdir = os.path.join(root, name)
    sig = _project_sig(pdir)
    hit = _PROJ.get(name)
    if hit and hit[0] == sig:
        return hit[1]
    with MODEL_LOCK:
        saved = (config.VAULT, config.SPECS_DIR, config.INDEX_MD, config.MEMORY_DIR, config.INBOX_DIR, config.ANOT_DIR)
        try:
            set_vault(pdir)
            model = build_model(True)
        finally:
            config.VAULT, config.SPECS_DIR, config.INDEX_MD, config.MEMORY_DIR, config.INBOX_DIR, config.ANOT_DIR = saved
    body = json.dumps(model, ensure_ascii=False, separators=(",", ":")).encode("utf-8", "replace")
    _PROJ[name] = (sig, body)
    return body
