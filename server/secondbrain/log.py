"""Log do servidor no stderr, com hora de Brasília."""
from __future__ import annotations

import sys
from datetime import datetime

from .config import TZ


def log(msg):
    print(f"[{datetime.now(TZ):%Y-%m-%d %H:%M:%S}] {msg}", file=sys.stderr, flush=True)
