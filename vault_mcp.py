#!/usr/bin/env python3
"""Entrada de compatibilidade: `python3 vault_mcp.py …` = `python3 -m secondbrain.mcp …`.
O código mora em server/secondbrain/ (ver CLAUDE.md)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "server"))

from secondbrain.mcp import main  # noqa: E402

if __name__ == "__main__":
    main()
