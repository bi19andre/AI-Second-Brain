"""Tarefa com debounce em thread própria."""
from __future__ import annotations

import threading
import time
import traceback

from ..log import log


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
