"""Notas de sessão (_inbox) e anotações livres."""
from __future__ import annotations

import os

from .. import config
from ..config import REPO, REPO_VAULT, VAULT_ROOT
from ..history import first_appearance, git_cat_blobs, git_log_files
from ..parsers import RE_DAY_PREFIX, _iso, _mk_date, _mtime_date, first_h1, split_frontmatter
from ..vaultio import _isfile, _read


# ───────────────────────── anotações ─────────────────────────

def collect_notes(no_history, stats):
    notes = {}
    live_inbox = set()
    if os.path.isdir(config.INBOX_DIR):
        live_inbox = {n for n in os.listdir(config.INBOX_DIR)
                      if n.endswith(".md") and not n.startswith("_") and _isfile(os.path.join(config.INBOX_DIR, n))}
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
        text = _read(os.path.join(config.INBOX_DIR, name)) if live else (blobs.get(hist[name]["last_key"]) or "")
        dm = RE_DAY_PREFIX.match(name)
        if dm:
            d = _mk_date(*dm.groups())
        elif name in hist:
            d = hist[name]["first"]
        else:
            d = _mtime_date(os.path.join(config.INBOX_DIR, name))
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
        vpre = os.path.basename(config.VAULT) + "/04_Anotações/"
        for n, d in first_appearance(git_log_files(VAULT_ROOT, vpre), vpre, lambda n: n.endswith(".md")).items():
            firsts[n] = min(d, firsts.get(n, d))
    if os.path.isdir(config.ANOT_DIR):
        for name in sorted(os.listdir(config.ANOT_DIR)):
            path = os.path.join(config.ANOT_DIR, name)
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
