"""Estado do modo ao vivo: modelos, versões, SSE e o retrato _status.html."""
from __future__ import annotations

import hashlib
import json
import secrets
import threading
import time
from datetime import datetime

from .. import config
from ..config import TZ
from ..live.watcher import GRAPH_WAIT_MAX, STATIC_EVERY
from ..log import log
from ..render import _u8, escape_embed, render_page
from ..vaultio import write_file_atomic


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
        from .. import context as vault_context
        um = gm.get("universo") or gm
        raiz = um.get("raiz") if um is not gm else (gm.get("vault") or config.VAULT)
        g = vault_context.Grafo(um, raiz or config.VAULT, um.get("memoria_dir") or gm.get("memoria_dir") or "")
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
