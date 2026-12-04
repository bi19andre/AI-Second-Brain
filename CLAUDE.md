# bi19 · ferramentas/second-brain (AI Second Brain) — Instruções para o Agente

Parte da pasta-mãe `/home/apoioest/bi19/` (mapa em `/home/apoioest/bi19/CLAUDE.md`). Git próprio, repo público
`bi19andre/AI-Second-Brain`. Vault: `/mnt/c/Users/crm/vault/BI19_dev/` (ADRs na série `02_Memory/`; arquitetura em
ADR-096). Comando: `/dev-bi19`. Regra de outra parte do bi19 não vale aqui.

Ferramenta aberta (MIT): painel ao vivo de um vault do Obsidian usado como memória de agente (specs, ADRs, notas e
grafo 3D). Interface em pt-BR; README em inglês. Movida de `/home/apoioest/vaultgraph` em 04/12/2026.

## Arquitetura (ADR-096) — refatoração em etapas

Dois lados ligados por um contrato JSON (`/data.json`, `/graph.json` e a carga embutida `#dados`):

- **Back (Python, só stdlib + networkx):** hoje `vault_status.py` (leitura, git, observador, servidor HTTP/SSE),
  `vault_graph.py`, `vault_mcp.py`, `vault_context.py`. Destino (etapa 2): pacote `secondbrain/`.
- **Front (`web/`, Vite + TypeScript; painéis em React/TSX a partir da etapa 4):** `web/index.html`,
  `web/src/styles/`, `web/src/legacy/` (o JS antigo, enquanto não migra). O motor do grafo (simulação, layouts,
  canvas, interação) fica em TS puro, fora do React.
- **O build gera UM HTML** (`static/panel.html`, com JS, CSS, fonte e ícone embutidos) e **ele fica no git**: quem
  usa a ferramenta não precisa de Node. O Python só injeta os dados (`__DATA__`) e o nome do lançador.

| Etapa | O quê | Estado |
|---|---|---|
| 1 | HTML/CSS/JS saem do `.py` para `web/`, sem mudar comportamento | feita (04/12/2026) |
| 2 | back quebrado no pacote `secondbrain/` | em andamento |
| 3 | tipos do contrato + fixture exportada pelo Python (`--json`) para o vitest | — |
| 4 | JS → TS/TSX por área; d3 por import (sai o CDN e a exceção de CSP) | — |
| 5 | tokens do design system bi19 | — |

## Comandos

- Testes Python: `python3 -m unittest discover -s tests -v` (na raiz). No Windows: `.venv\Scripts\python.exe -m unittest discover -s tests -v`.
- Build do front: `cd web && npm install && npm run build` → grava `static/panel.html`. **Mudou algo em `web/`,
  rode o build e commite o `static/panel.html` junto**: `tests/test_panel_html.py` barra HTML desatualizado.
- Painel ao vivo: `./vault-panel.sh start|stop|status|restart|open` (lê o `local.env`; porta e vault lá).

## Regras

- **Design system da marca bi19** (`https://claude.ai/artifact/2mkcquPsxetoeAPBuhZLbt`) para cor, componente,
  tipografia e texto visível; falta algo, propor a inclusão lá antes de criar aqui.
- O painel **só lê** o vault (grava apenas o `_status.html` gerado) e **nunca lê `raw/`**.
- Back sem dependência além de networkx/scipy; front sem dependência em tempo de execução vinda de CDN (meta da etapa 4).
- Texto da interface em pt-BR correto.

## Instalações

- Linux/WSL: esta pasta. O painel do usuário roda daqui na porta 8766 (`local.env`).
- Windows: clone separado em `C:\Users\crm\vaultgraph` (com `.venv`), atualiza por `git pull`.
