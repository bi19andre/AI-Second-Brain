"""Servidor HTTP local (127.0.0.1): página, /data.json, /graph.json, /events (SSE), /context.md e /healthz."""
from __future__ import annotations

import json
import os
import signal
import sys
import threading
import time
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from . import config
from .config import LANCADOR, REPO, TZ, VAULT_ROOT
from .live.jobs import DebouncedJob
from .live.state import LiveState
from .live.watcher import COST_LOG_EVERY, DEBOUNCE_GRAPH, DEBOUNCE_STATUS, KEEPALIVE, UNI_EVERY, VaultWatcher, affects_graph, affects_status
from .log import log
from .model.graph_model import build_graph_safe
from .model.status import MODEL_LOCK, _BASE, build_model, project_json
from .render import _u8
from .vaultio import _LiveCache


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
                    if proj and proj != os.path.basename(_BASE[0] or config.VAULT):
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
            return {"ok": True, "pid": os.getpid(), "porta": port, "vault": config.VAULT, **p,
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
    html_path = a.html or os.path.join(config.VAULT, "_status.html")
    stop = threading.Event()
    state = LiveState(html_path, no_history, write_static=not a.no_static)
    agent_mem = None
    try:   # a memória do agente entra no grafo (vault_graph.MEMORY_DIR); sem networkx, fica de fora
        from . import graph as vault_graph
        agent_mem = vault_graph.MEMORY_DIR if os.path.isdir(vault_graph.MEMORY_DIR) else None
        graph_ok = True
    except ImportError as e:
        graph_ok = False
        state.grafo_estado = "indisponivel"
        state.grafo_msg = f"networkx não está disponível no python3 ({e}). Instale com: pip install networkx"
    state.graph_expected = graph_ok

    config.LIVE_CACHE = _LiveCache()
    watcher = VaultWatcher(config.VAULT, agent_mem, (REPO, VAULT_ROOT), on_change=lambda ch: on_change(ch), stop=stop)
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
    _BASE[0] = config.VAULT
    log(f"painel ao vivo em http://localhost:{a.port}  · vault {config.VAULT} · pid {os.getpid()}")

    def rebuild_status(reasons):
        t0 = time.time()
        motivo = ", ".join(sorted(reasons)[:4]) + (f" (+{len(reasons) - 4})" if len(reasons) > 4 else "")
        try:
            config.LIVE_CACHE.sigs = watcher.sigs
            config.LIVE_CACHE.heads = dict(watcher.heads)
            with MODEL_LOCK:
                model = build_model(no_history)
            config.LIVE_CACHE.prune()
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
            gm, estado, msg = build_graph_safe(config.VAULT)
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
        raiz, principal = os.path.dirname(config.VAULT), os.path.basename(config.VAULT)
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
