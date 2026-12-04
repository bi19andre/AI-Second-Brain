# bi19 · ferramentas/second-brain (AI Second Brain) — Instruções para o Agente

Parte da pasta-mãe `/home/apoioest/bi19/` (mapa em `/home/apoioest/bi19/CLAUDE.md`). Git próprio, repo público
`bi19andre/AI-Second-Brain`. Vault: `/mnt/c/Users/crm/vault/BI19_dev/` (ADRs na série `02_Memory/`; arquitetura em
ADR-096). Comando: `/dev-bi19`. Regra de outra parte do bi19 não vale aqui.

Ferramenta aberta (MIT): painel ao vivo de um vault do Obsidian usado como memória de agente (specs, ADRs, notas e
grafo 3D). Interface em pt-BR; README em inglês. Movida de `/home/apoioest/vaultgraph` em 04/12/2026.

## Arquitetura (ADR-096) — refatoração em etapas

Dois lados ligados por um contrato JSON (`/data.json`, `/graph.json` e a carga embutida `#dados`):

- **Back (`server/`, Python, só stdlib + networkx):** pacote `server/secondbrain/` (testes em `server/tests/`, `pyproject.toml` e `requirements.txt` em `server/`) — `cli`, `config` (caminhos do vault: mudam com
  `--vault` e na montagem de outro projeto, então **leia sempre `config.X`**, nunca `from .config import VAULT`),
  `parsers`, `history` (git), `model/` (specs, adrs, notes, status = `/data.json`, graph_model = `/graph.json`),
  `graph` (networkx + relatório `_graph.html` avulso), `context`, `mcp`, `live/` (watcher, jobs, state), `server`,
  `render`, `vaultio`, `obsidian`, `log`. Na raiz ficam só entradas finas (`vault_status.py`, `vault_graph.py`,
  `vault_mcp.py`, que põem `server/` no `sys.path`): os lançadores reconhecem o processo pelo nome `vault_status.py` e as configs de MCP dos usuários
  apontam para `vault_mcp.py` — **não remova**. `pip install ./server` dá os comandos `secondbrain` e
  `secondbrain-mcp`. O venv continua na raiz (`.venv`, os lançadores procuram lá).
- **Front (`web/`, Vite + TypeScript; painéis em React/TSX a partir da etapa 4):** `web/index.html`,
  `web/src/styles/`, `web/src/legacy/` (o JS antigo, enquanto não migra). O motor do grafo (simulação, layouts,
  canvas, interação) fica em TS puro, fora do React.
- **O build gera UM HTML** (`server/secondbrain/static/panel.html`, com JS, CSS, fonte e ícone embutidos) e **ele fica no git**: quem
  usa a ferramenta não precisa de Node. O Python só injeta os dados (`__DATA__`) e o nome do lançador.

| Etapa | O quê | Estado |
|---|---|---|
| 1 | HTML/CSS/JS saem do `.py` para `web/`, sem mudar comportamento | feita (04/12/2026) |
| 2 | back quebrado no pacote `server/secondbrain/` | feita (04/12/2026) |
| 3 | tipos do contrato (zod) + fixture gerada pelo Python a partir de um vault sintético | feita (04/12/2026) |
| 4 | JS → TS/TSX por área; d3 por import (sai o CDN e a exceção de CSP) | — |
| 5 | tokens do design system bi19 | — |

## Comandos

- Testes Python: `cd server && python3 -m unittest discover -s tests -v`. No Windows: `cd server; ..\.venv\Scripts\python.exe -m unittest discover -s tests -v`.
- Build do front: `cd web && npm install && npm run build` → grava `server/secondbrain/static/panel.html` (sem esvaziar a
  pasta: o `graph_report.html` mora lá). **Mudou algo em `web/`, rode o build e commite o `panel.html` junto**: `server/tests/test_panel_html.py` barra HTML desatualizado.
- Testes do front: `cd web && npm test` (vitest) e `npm run typecheck`.
- **Contrato back ↔ front** (a carga `#dados`, `/data.json`, `/graph.json`): schemas zod estritos em
  `web/src/contract/schema.ts` (o app importa só os tipos); fixture `web/test/fixtures/contrato.json`, gerada de um
  vault SINTÉTICO por `server/tests/contrato.py` (git de datas fixas, relógio congelado; nada de vault real, o repo é
  público). `server/tests/test_contrato.py` barra o Python que mudou o formato sem regravar a fixture;
  `web/test/contract.test.ts` barra o schema que não aceita a fixture. **Mudou o formato de propósito:**
  `cd server && python3 -m tests.contrato --gravar`, ajuste o schema, `cd web && npm test` e `npm run build`
  (o schema está em `src/`, o carimbo muda). Campo que pode vir nulo entra em `NULAVEIS` do teste e ganha os dois
  casos no vault sintético.
- Painel ao vivo: `./vault-panel.sh start|stop|status|restart|open` (lê o `local.env`; porta e vault lá).
  **Mexeu no `server/`, reinicie o painel** (`./vault-panel.sh restart`): o processo de pé importa módulos sob
  demanda (contexto, grafo) e pega arquivo movido ou meio editado.
- Conferência de refatoração do back: servidor novo em porta própria (8798+) contra o de antes, comparando
  `/data.json`, `/graph.json` e `/data.json?projeto=…` sem os campos de tempo. Cópia do HEAD por `git archive` não leva
  o `local.modules.json` (fora do git): copie, ou os módulos dos ADRs saem sem os sinônimos.

## Regras

- **Design system da marca bi19** (`https://claude.ai/artifact/2mkcquPsxetoeAPBuhZLbt`) para cor, componente,
  tipografia e texto visível; falta algo, propor a inclusão lá antes de criar aqui.
- O painel **só lê** o vault (grava apenas o `_status.html` gerado) e **nunca lê `raw/`**.
- Back sem dependência além de networkx/scipy; front sem dependência em tempo de execução vinda de CDN (meta da etapa 4).
- Texto da interface em pt-BR correto.

## Instalações

- Linux/WSL: esta pasta. O painel do usuário roda daqui na porta 8766 (`local.env`).
- Windows: clone separado em `C:\Users\crm\vaultgraph` (com `.venv`), atualiza por `git pull`.
