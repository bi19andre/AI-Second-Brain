# AI Second Brain

A live dashboard for an **Obsidian vault used as the memory of an AI coding agent**: specs, decision records (ADRs),
session notes and a 3D graph of the whole vault, updated as you write.

Built by [bi19](https://bi19.app). Interface in Portuguese (pt-BR).

**The method behind it:** the free eBook
[*Segundo cérebro para agentes de IA*](https://bi19.app/pt/books/second-brain) (*A Second Brain for AI Agents*,
[English edition](https://bi19.app/books/second-brain)) — a step-by-step guide to giving your coding agent a project
memory.

## What it shows

- **Graph** — the whole vault as a slowly drifting 3D universe (Obsidian-like 2D physics with a limited 3D sway).
  One color per project (click the dot to change it); show/hide projects, attachments, uncited ADRs and
  number-only citations; orphans orbit in a ring around the core; center, link and repel forces like Obsidian's, plus
  *Separação dos projetos*, an extra repulsion between projects that spreads them into islands on the same map.
  - **Layers view** — *Vista* → *Camadas* (in *Tela*, remembered) swaps the free layout for concentric rings, from the
    inside out: specs (`01_Specs`), context (`00_Context`, glossary and each `CLAUDE.md`), memory (`02_Memory`, the
    agent memory and each `MEMORY.md`), QA (`03_QA`) and others. The folders count at any depth (a section with its
    own structure, like `Project_dev/section/00_Context`, lands in the right ring); attachments follow their folder. Each ring's area follows its number of docs; dashed borders with the
    layer's name and count; the disc stays flat (no 3D depth) so the rings read; no orphan ring. A *Camadas* section in
    the settings sets the ring line (dashes, dots, solid or none), its width and opacity, a background opacity for the
    rings (0 = none) and, per layer, the ring color, the background color (defaults from the bi19 data palette) and
    whether its background shows.
  - **Projects view** — *Vista* → *Projetos* puts each project in its own circle: the circle wraps the project's docs,
    the circles never overlap and gather in the middle, and each project settles as its own Obsidian-like disc (the
    center force pulls each doc to its project's center). *Separação dos projetos* (in *Forças*) sets the gap between
    the circles. A *Círculos* section has the same options as *Camadas* (line, width, opacity, background and, per
    project, border color, background color and whether the background shows); the colors default to the project's.
  - **Search** — type in the side column to list the most central matching docs; hover lights one up on the map,
    Enter or click centers it (revealing it if a filter, hidden project or isolation was hiding it).
  - **Labels** — *Sem* (none), *No foco* (the hovered/selected doc and its most central neighbors, the default) or
    *Principais* (the most central docs that fit, more as you zoom in); adjustable text size.
  - **Drag and isolate** — dragging a node pulls its neighbors along; drop it on the corner square to see only it and
    its neighbors, with a *Voltar* (back) button to undo; *Saltos* 1/2/3 widens it to neighbors of neighbors
    (direct neighbors stay bright, the farther ones dimmed).
  - **Communities and bridges** — Louvain communities computed by the server (networkx, fixed seed); color the
    stars by project or by community, click a community to see only it, and a *Pontes* (bridges) list of docs whose
    links spread across the most communities (participation coefficient), also flagged in the node panel. *Como é
    calculado* opens a method panel (communities, bridges, PageRank: how each is computed, how to read it, what it is
    for and its limits), with this vault's own numbers.
  - **Pin** — double-click a star (or *Fixar posição* in its panel) to hold it in place, dashed ring; a pinned node
    you drag stays pinned where you drop it. Pins are saved in the browser; *Soltar nós fixados* releases all.
  - **Full screen and side column** — the map toolbar collapses the side column (remembered) and goes full screen
    (hides the menu, the frame margins and the side column; Esc leaves).
  - **Header and settings** — the side column opens with the bi19 brand row: the name on the right and a gear right
    after it that opens the settings (filters, screen, forces); the gear also spins while data is loading or the
    graph is being rebuilt, pulling the name behind it. With the side column collapsed or in full screen, a settings
    button shows on the map toolbar instead. The live indicator sits on the map, bottom right.
  - **Collapsible sections** — *Projetos*, *Comunidades* and *Pontes* in the side column open and close; the page
    always starts with them closed.
- **Themes** — *Tema* at the bottom of the menu (remembered), all from the brand palette: *Noite* (dark, the starry
  universe), *Papel* (editorial light on the brand's beige paper with the brand grid), *Planta* (the brand's dark
  blue-gray as blueprint paper, light grid), *Névoa* (cool soft gray with a fine dot pattern) and *Grafite* (a
  graphite gradient, `#232526` → `#414345`, with the solid parts in its darkest tone). Outside *Noite* the
  graph is drawn flat over the theme background (solid dots, hairline links, no glow). The same menu sets the
  *Textura* (the pattern over the background), remembered per theme: *Quadriculado* (the brand grid), *Grade*,
  *Pontos*, *Diagonais*, *Linho*, *Granulado* or *Liso*; it takes its ink from the theme. Side column and the boxes
  over the map keep a solid background.
- **Context pack** — in the node panel (and in the isolation bar), copy or open a Markdown pack with the doc and its
  neighbors (1–3 hops), each with its path so an agent can cite it, within a token limit (2k–32k): the central doc
  first, a one-line map of every doc in the cut, then as many neighbor texts as fit. Served by the live panel at
  `/context.md?id=<doc path>&saltos=1&tokens=8000`.
- **Specs** — kanban (*Not started → In progress → Done*) or a progress table with status KPIs, criteria
  checkboxes and stale-spec warnings.
- **Timeline** — one lane per spec, colored by status over time (status colors are editable).
- **ADRs** — per day/week as stacked bars, a calendar heatmap or lines (per period or cumulative), by status or module.
- **Notes** — session notes and free-form notes over time.
- **Project switcher** — any project folder of the vault with `01_Specs/` or `02_Memory/ADR-*.md`.

Everything runs locally: a small Python server (standard library + networkx) on `127.0.0.1`.

## Requirements

- **Python 3.9+**
- **networkx** and **scipy** (installed below; networkx's PageRank uses scipy) — without them the panel still works, but the Graph tab shows a notice
- **git** — optional, only for the spec history/timeline
- A modern browser (Chrome, Edge, Firefox, Safari). No internet access needed: everything is bundled in the page

## Installation

### 1. Get the code

```bash
git clone https://github.com/bi19andre/AI-Second-Brain.git
cd AI-Second-Brain
```

### 2. Create a virtual environment and install networkx

Linux / macOS / WSL:

```bash
python3 -m venv .venv
.venv/bin/pip install -r server/requirements.txt
```

Windows (PowerShell):

```powershell
py -m venv .venv
.venv\Scripts\pip install -r server\requirements.txt
```

`vault-panel.sh` picks `./.venv/bin/python3` and `vault-panel.ps1` picks `.venv\Scripts\python.exe` automatically.

### 3. Configure your vault

```bash
cp local.env.example local.env
```

Edit `local.env` (it is git-ignored):

| Variable | Required | What it is |
|---|---|---|
| `VAULT_PANEL_VAULT` | yes | **Main project**: the vault folder whose specs/ADRs you track (has `01_Specs/` and/or `02_Memory/`). Its **parent** is treated as the whole Obsidian vault — every sibling folder becomes a project in the graph. |
| `VAULT_PANEL_MEMORY` | no | Folder with your AI agent's memory notes (`*.md`). They join the graph as "agent memory". |
| `VAULT_PANEL_REPO` | no | A git repo that keeps a synced copy of the vault under `docs/vault/<project>/`. Enables the spec history (timeline, sparklines). |
| `VAULT_PANEL_REPO_VAULT` | no | Path of that copy inside the repo, if not `docs/vault/<project>`. |
| `VAULT_PANEL_EXCLUDE` / `VAULT_PANEL_EXCLUDE_KEEP` | no | Subfolders of generated files to leave out of the graph (comma-separated), and file names inside them to keep. |
| `VAULT_PANEL_MODULES` | no | Path to a module-synonyms file (default `./local.modules.json`, see `local.modules.example.json`). |
| `VAULT_PANEL_PYTHON` | no | Python to use, if not the `.venv` one. |
| `VAULT_PANEL_PORT` | no | Port (default `8765`). |
| `VAULT_PANEL_NO_STATIC` | no | `1` = don't write the static snapshot `<project>/_status.html` into the vault. |

Example vault layout:

```
ObsidianVault/            ← the whole vault (parent folder)
├── MyProject_dev/        ← VAULT_PANEL_VAULT
│   ├── 00_Context/_INDEX.md
│   ├── 01_Specs/*.md
│   ├── 02_Memory/ADR-0001-some-decision.md
│   ├── 02_Memory/_inbox/*.md
│   └── 04_Anotações/*.md
└── OtherProject_dev/     ← shows up in the graph and in the project switcher
```

### 4. Run

```bash
./vault-panel.sh open
```

This starts the live panel in the background and opens `http://localhost:8765` (or your port) in the browser.

| Command | Does |
|---|---|
| `./vault-panel.sh start` | start in the background (pid/log in `~/.local/state/vault-panel/`) |
| `./vault-panel.sh open` | start if needed and open the browser |
| `./vault-panel.sh status` | is it up? versions, CPU, watcher cost |
| `./vault-panel.sh stop` / `restart` | stop / restart |
| `./vault-panel.sh ensure` | idempotent, silent start — for hooks |

On Windows the same commands come from `vault-panel.ps1` (next section).

### Windows (native, recommended)

Clone the repo on the Windows side (for example `C:\Users\you\AI-Second-Brain`), create the `.venv` as in step 2 and
write `local.env` with Windows paths (`VAULT_PANEL_VAULT=C:\Users\you\Documents\ObsidianVault\MyProject_dev`).
Then, in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File vault-panel.ps1 open
```

`start`, `stop`, `status`, `restart`, `open` and `ensure` work as in the table above; pid and log go to
`%LOCALAPPDATA%\vault-panel\panel-<port>.*`. The server starts detached (no window, it does not hold the caller's
console or pipe), so `ensure` returns at once even when called from WSL through `powershell.exe`.

Reading the vault natively is much faster than through WSL's `/mnt/c`: on a vault of ~4,500 notes the first graph
takes about 3 s (about 12 s from WSL) and a full scan about 70 ms (about 3 s from WSL).

`VAULT_PANEL_MEMORY` and `VAULT_PANEL_REPO` may point into WSL (`\\wsl.localhost\Ubuntu\home\you\...`).

Git refuses a repo owned by someone else ("dubious ownership": a WSL repo seen from Windows, a Windows repo seen from
WSL, another user's repo on Linux). The panel only reads it, so on every platform it allows the configured repo on
its own git commands (`-c safe.directory=...`) without touching your git config.

### Windows with the panel in WSL

Run the panel inside WSL and point `VAULT_PANEL_VAULT` to the vault through `/mnt/c/...`
(for example `/mnt/c/Users/you/Documents/ObsidianVault/MyProject_dev`). WSL does not get file-change events for
files written by Windows, so the server **polls**: hot files every 2 s, a full scan every 60 s. Reading each file
through `/mnt/c` is slow (about 2 ms a file), so the graph keeps every note's text in memory with its modification
time and size, and a rebuild only rereads what the scans saw change: the first build reads everything, later ones
take a few seconds on a vault of ~4,500 notes. "Open in Obsidian" links point to the Windows path (or to
`\\wsl.localhost\<distro>\...` for a vault inside WSL), and `./vault-panel.sh open` opens the Windows browser.
On Linux and macOS the links use the vault's own path.

### Start it automatically (optional)

With [Claude Code](https://claude.com/claude-code), add a `SessionStart` hook to `.claude/settings.json`:

```json
{ "hooks": { "SessionStart": [ { "hooks": [
  { "type": "command", "command": "bash /path/to/AI-Second-Brain/vault-panel.sh ensure >/dev/null 2>&1 || true", "timeout": 10 }
] } ] } }
```

Panel on Windows (from Claude Code on Windows, or in WSL through `powershell.exe`):

```json
{ "type": "command", "command": "powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\\path\\to\\AI-Second-Brain\\vault-panel.ps1 ensure", "timeout": 10 }
```

### Static snapshot (no server)

```bash
.venv/bin/python3 vault_status.py --vault /path/to/MyProject_dev --html snapshot.html
```

`--no-history` and `--no-graph` make it faster; `--json PATH` exports the data model.

## Vault conventions

| Path | Used for |
|---|---|
| `01_Specs/*.md` | specs: status (frontmatter `status:` or a `**Status:**` line), `- [ ]` criteria |
| `00_Context/_INDEX.md` | optional status tag and `~NN%` estimate per spec |
| `02_Memory/ADR-NNNN-*.md` | decision records: number, title, date, status, affected module |
| `02_Memory/_inbox/*.md` | session notes |
| `04_Anotações/*.md` | free-form notes (the folder keeps its Portuguese name, "Notes") |

Links count as Obsidian does (`[[wikilink]]`, `[text](file.md)`, `![[attachment]]`); "ADR-1234" mentions and
paths in backticks are kept as a separate, optional layer. Attachments respect Obsidian's *Excluded files*.
`raw/` folders are never read.

## Use it from an agent (MCP)

`vault_mcp.py` is a stdio MCP server (standard library + networkx) that gives an agent the same graph: the whole vault
(every project and the agent memory, no attachments). It reads the same `VAULT_PANEL_*` settings, from the environment
or from `local.env` next to it.

| Tool | What it returns |
|---|---|
| `search_docs` | Docs whose name or path match the words, most central first, with the `id` to use in the other tools |
| `read_doc` | The full Markdown of one doc |
| `neighbors` | Docs within 1–3 hops, closest and most central first |
| `vault_metrics` | Counts, orphans, never-cited ADRs, unresolved references, most central docs, communities, bridges |
| `context_pack` | The token-bounded context pack described above |

Claude Code:

```bash
claude mcp add vault -- python3 /path/to/AI-Second-Brain/vault_mcp.py
```

On Windows, use the `.venv` Python: `claude mcp add vault -- C:\path\to\AI-Second-Brain\.venv\Scripts\python.exe C:\path\to\AI-Second-Brain\vault_mcp.py`
(from WSL the same `python.exe` runs through interop, with the Windows paths in `local.env`).

Other clients take the same command in their MCP config (`"command": "python3", "args": ["/path/to/vault_mcp.py"]`).
Use the Python that has networkx (the `.venv` one, if you made it). The first call waits for the graph (seconds); after
that the graph is cached and rebuilt in the background every `VAULT_MCP_TTL` seconds (default 120). The server only
reads files that are nodes of the graph, inside the vault or the memory folder, and logs to stderr only.

## Tests

```bash
cd server && python3 -m unittest discover -s tests -v
```

On Windows: `cd server; ..\.venv\Scripts\python.exe -m unittest discover -s tests -v`.

They build a small temporary vault (needs networkx) and check the context pack, the graph queries, the read cache, the
"Open in Obsidian" path on each platform and the MCP server end to end (a real process speaking JSON-RPC over stdio,
in UTF-8 both ways). Checked on Linux (WSL) and on Windows.

## Development

```
server/                   back end: Python, standard library + networkx
  secondbrain/            the package
    cli.py                command line (python3 -m secondbrain = python3 vault_status.py)
    config.py             vault paths (they change with --vault: always read config.X)
    parsers.py            frontmatter, titles, status, checkboxes, ADR citations
    history.py            git history
    model/                specs, ADRs, notes, the panel model (/data.json) and the graph model (/graph.json)
    graph.py              the vault graph (networkx) and the standalone _graph.html report
    context.py, mcp.py    context packs and the MCP server
    live/                 vault watcher (polling), debounced jobs, live state
    server.py, render.py  local HTTP server (SSE) and the page with its embedded data
    static/               panel.html (built from web/) and graph_report.html
  tests/
  pyproject.toml, requirements.txt
web/                      front end: the page, Vite + TypeScript (TSX panels next)
vault_status.py, vault_graph.py, vault_mcp.py   entry points kept for existing commands and MCP configs
vault-panel.sh, vault-panel.ps1                 launchers of the live panel
```

`pip install ./server` also works and adds the `secondbrain` and `secondbrain-mcp` commands.

The page lives in `web/` (Vite + TypeScript) and is built into a single file, `server/secondbrain/static/panel.html` (scripts,
styles, font and icon inlined). That file is committed, so running the panel needs only Python; the Python side fills
in the data. After changing anything in `web/`:

```bash
cd web && npm install && npm run build
```

and commit `server/secondbrain/static/panel.html` with it: `server/tests/test_panel_html.py` fails when the built page is older than its sources.

Front-end tests: `cd web && npm test`. The data the Python side sends to the page (`/data.json`, `/graph.json` and
the payload embedded in the page) is a contract: strict zod schemas in `web/src/contract/schema.ts`, checked against
a fixture that `server/tests/contrato.py` builds from a synthetic vault. When the shape changes on purpose,
regenerate it with `cd server && python3 -m tests.contrato --gravar` and update the schema.
The refactoring plan (Python package + TSX panels) is in `CLAUDE.md`.

## Troubleshooting

- **"Not a vault project folder" on startup** (the panel prints it in Portuguese: *não parece a pasta de um projeto do
  vault*) — `VAULT_PANEL_VAULT` must point to a project folder that has `01_Specs/` or `02_Memory/`, not to the vault root.
- **Graph tab says networkx is missing** — install it in the Python the panel uses (`.venv/bin/pip install networkx`)
  or set `VAULT_PANEL_PYTHON`.
- **Port already in use** — set another `VAULT_PANEL_PORT` (each port is a separate instance).
- **Something looks stale** — `./vault-panel.sh status` (or `vault-panel.ps1 status`) shows the last rebuild and errors;
  the log is in `~/.local/state/vault-panel/panel-<port>.log` (Windows: `%LOCALAPPDATA%\vault-panel\panel-<port>.log`).

## Privacy

The server listens on `127.0.0.1` only, checks the `Host` header (DNS-rebinding protection) and sends a strict
Content-Security-Policy. Nothing is uploaded anywhere and the page makes no external requests. Your paths
live in `local.env` and `local.modules.json`, both git-ignored.

## Credits

- [Google Sans](https://fonts.google.com/specimen/Google+Sans) — SIL Open Font License 1.1 (`web/src/assets/google-sans-OFL.txt`), embedded.
- [Lucide](https://lucide.dev) icons — ISC License, embedded as SVG paths.
- [d3](https://d3js.org) — ISC License, bundled (only the modules the panel uses).
- [networkx](https://networkx.org) — BSD-3-Clause.

## License

MIT — see [LICENSE](LICENSE).
