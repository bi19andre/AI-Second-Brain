"""Caminho do link "Abrir no Obsidian" em cada plataforma (WSL: Obsidian no Windows)."""
from __future__ import annotations

import os
import re


def no_wsl():
    """Linux do WSL (o Obsidian, então, roda no Windows)?"""
    if os.name == "nt":
        return False
    if os.environ.get("WSL_DISTRO_NAME"):
        return True
    try:
        with open("/proc/sys/kernel/osrelease", encoding="ascii", errors="replace") as f:
            return "microsoft" in f.read().lower()
    except OSError:
        return False


def obsidian_path(path):
    """Caminho absoluto para o link obsidian://open?path=…, como o Obsidian o enxerga. Windows, Linux e Mac: o próprio
    caminho. WSL (Obsidian no Windows): /mnt/c/Users/x → C:\\Users\\x, e caminho do Linux pela rede do WSL
    (\\\\wsl.localhost\\<distro>\\…); sem o nome da distro, None (sem link)."""
    if not path:
        return None
    path = os.path.abspath(path)
    if not no_wsl():
        return path
    m = re.match(r"/mnt/([a-zA-Z])(?=/|$)(.*)$", path)
    if m:
        return m.group(1).upper() + ":" + (m.group(2) or "/").replace("/", "\\")
    distro = os.environ.get("WSL_DISTRO_NAME")
    return "\\\\wsl.localhost\\" + distro + path.replace("/", "\\") if distro else None
