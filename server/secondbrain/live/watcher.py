"""Observador do vault por polling (conjunto quente a cada 2 s, varredura completa a cada 60 s)."""
from __future__ import annotations

import os
import re
import threading
import time
import traceback
from datetime import datetime

from ..config import TZ
from ..history import head_sig
from ..log import log
from ..model.specs import SPEC_EXCLUDE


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
