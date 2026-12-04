"""Histórico git (subprocess): log por arquivo, blobs em lote, assinatura do HEAD."""
from __future__ import annotations

import codecs
import os
import subprocess
import sys
from datetime import datetime

from . import config
from .config import TZ


GIT_ERRORS = []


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
    c, key = config.LIVE_CACHE, (repo, pathspec, renames)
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
    c = config.LIVE_CACHE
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
