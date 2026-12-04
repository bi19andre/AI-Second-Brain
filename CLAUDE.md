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
- **Front (`web/`, Vite + TypeScript; painéis em React 19/TSX, migrando na etapa 4e):** `web/index.html`, `web/src/main.ts`
  (entrada), `web/src/styles/`, `web/src/vendor/d3.ts` (só os submódulos usados, expostos em `window.d3` para o
  legado; o motor e o universo importam `d3-*` direto, inclusive `d3-transition`), `web/src/lib/` (datas, texto e números, sem DOM), `web/src/ui/` (DOM `h`/`sv`, ícones Lucide, status,
  tooltip, controles), `web/src/data/` (carga embutida, status e índices, grafo da tela, projeto aberto e o
  protocolo do modo ao vivo: SSE, versões, buscas sem sobreposição; a tela entra por ganchos), `web/src/graph/`
  (config e preferências do mapa, modelo e recorte, forças próprias, nós fixados, cores dos projetos e projetos
  ocultos, `motor.ts`, dono do estado do mapa: modelo `G`, recorte aplicado, simulação, zoom, arraste e ponteiro, e
  `universo.ts`, o desenho 3D: laço de quadros, giro, estrelas, anéis, círculos, rótulos, nó sob o ponteiro e
  enquadramento. O universo se registra no motor ao ser importado (`registrarUniverso`); a tela entra por ganchos
  via `registrarMotor`), `web/src/panels/` (painéis em React: cada aba migrada é uma ilha montada no contêiner
  dela pelo legado, via `panels/ilhas.tsx`; `comum.tsx` tem a ilha, os controles e o link do Obsidian com o mesmo DOM
  e as mesmas classes dos antigos; `graficos/` tem períodos, barras, calor, linhas e o cartão de gráfico; `raias.ts`/`Raias.tsx`, a raia de status de
  uma spec, da Linha do tempo e da gaveta; as cores editáveis dos status ficam em `ui/coresDeStatus.ts`; `Gaveta.tsx` é a gaveta modal da spec e do
  Método, com API imperativa para o legado: `abrirSpec`, `abrirMetodo`, `fecharGaveta`; `Tema.tsx`, o menu de tema e textura do pé da lateral; `PainelDoNo.tsx`, o detalhe do nó selecionado no mapa; `Legenda.tsx`, a legenda da lateral e a seção Filtros; `Configuracoes.tsx`, a caixa Configurações sobre o mapa; `Ferramentas.tsx`, os botões sobre o mapa e a barra de isolamento; `sobreOMapa.ts`, a dica e o alvo de soltar; `Busca.tsx`, a busca do mapa na lateral; `Cabecalho.tsx`, título com o seletor de projeto, resumo e rodapé; `AoVivo.tsx`, o indicador ao vivo do cabeçalho e da gaveta; `engrenagem.ts`, a engrenagem que puxa o título), `web/src/contract/` e
  `web/src/legacy/panel.js` (o JS antigo, que importa os módulos já
  tipados e encolhe a cada etapa). O motor do grafo (simulação, layouts, canvas, interação) fica em TS puro, fora do React.
- **O build gera UM HTML** (`server/secondbrain/static/panel.html`, com JS, CSS, fonte e ícone embutidos) e **ele fica no git**: quem
  usa a ferramenta não precisa de Node. O Python só injeta os dados (`__DATA__`) e o nome do lançador.

| Etapa | O quê | Estado |
|---|---|---|
| 1 | HTML/CSS/JS saem do `.py` para `web/`, sem mudar comportamento | feita (04/12/2026) |
| 2 | back quebrado no pacote `server/secondbrain/` | feita (04/12/2026) |
| 3 | tipos do contrato (zod) + fixture gerada pelo Python a partir de um vault sintético | feita (04/12/2026) |
| 4 | JS → TS/TSX por área: 4a d3 por import (sem CDN) · 4b utilitários (`lib/`, `ui/`) · 4c dados e modo ao vivo · 4d motor do grafo · 4e painéis em TSX | 4a–4d e 4e.1–4e.9 (Anotações, ADRs, Linha do tempo, página Specs, gavetas, menu de tema, painel do nó, legenda e filtros, caixa Configurações, ferramentas e isolamento, busca do mapa; o painel 2D oculto saiu, cabeçalho, rodapé e indicador ao vivo) feitas (04/12/2026); abas e a cola da aba Grafo a seguir |
| 5 | tokens do design system bi19 | — |

## Comandos

- Testes Python: `cd server && python3 -m unittest discover -s tests -v`. No Windows: `cd server; ..\.venv\Scripts\python.exe -m unittest discover -s tests -v`.
- Build do front: `cd web && npm install && npm run build` → grava `server/secondbrain/static/panel.html` (sem esvaziar a
  pasta: o `graph_report.html` mora lá). **Mudou algo em `web/`, rode o build e commite o `panel.html` junto**: `server/tests/test_panel_html.py` barra HTML desatualizado.
- Testes do front: `cd web && npm test` (vitest) e `npm run typecheck`. O `typecheck` e o `build` rodam também o
  `npm run check:legado` (`web/scripts/checar-legado.mjs`): o tsc com checkJs no `legacy/panel.js`, barrando só nome
  não definido e atribuição a import/const — no JS isso passa no build e quebra em tempo de execução.
- **Painel em React:** a ilha desenha síncrona (`flushSync`), como as funções antigas; o estado dos filtros vive no
  componente e o legado só repassa os dados novos. Teste de componente (`test/*.test.tsx`, happy-dom) precisa do
  `#tip` no documento antes de importar (o tooltip o pega ao carregar; sem ele a ilha sai vazia, sem erro) e de um
  `await` depois do clique (o React aplica no fim do evento). Callback passado ao `showTip` deve ser ESTÁVEL
  (`useCallback`): a dica chama o `off` anterior quando ele muda, e uma função nova a cada movimento apaga o realce.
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
  o `local.modules.json` (fora do git): copie, ou os módulos dos ADRs saem sem os sinônimos. Lançou à mão com
  `--vault`? Passe também `VAULT_PANEL_VAULT` no ambiente (o `vault-panel.sh` exporta o `local.env`): o git do vault
  real (`VAULT_ROOT`) vem da env, não do `--vault`, e sem ela o histórico das specs sai sem o vault.
- Conferência de refatoração do front: o mesmo `/data.json` + `/graph.json` renderizado no `panel.html` do HEAD e no
  novo (`render.PANEL_HTML` trocado), screenshots aba por aba comparados por pixel (o grafo difere só pela animação);
  interação (tooltip do grafo, gaveta da spec, linha) num servidor em porta própria.

## Regras

- **Design system da marca bi19** (`https://claude.ai/artifact/2mkcquPsxetoeAPBuhZLbt`) para cor, componente,
  tipografia e texto visível; falta algo, propor a inclusão lá antes de criar aqui.
- O painel **só lê** o vault (grava apenas o `_status.html` gerado) e **nunca lê `raw/`**.
- Back sem dependência além de networkx/scipy; front sem nada de CDN (tudo no bundle; a CSP não abre exceção).
- Estado compartilhado do front mora em `src/data/` como binding vivo de ES (`export let D`): quem importa lê o
  valor atual, e só o setter do módulo troca (`setStatus`, `setGrafo`, `setEstadoDoGrafo`, `setProj`). Importado não
  aceita atribuição: `D = x` no legado é TypeError em tempo de execução, não erro de build.
- A versão do grafo que o aviso do SSE traz é a do `/graph.json` de cima (`GR_VERSAO`), nunca a do universo, que não
  tem versão: comparar com `GR.versao` baixava o grafo inteiro a cada aviso.
- Front novo em `src/` tem teste vitest (`web/test/`; DOM com `// @vitest-environment happy-dom` no topo do arquivo).
- Texto da interface em pt-BR correto.

## Instalações

- Linux/WSL: esta pasta. O painel do usuário roda daqui na porta 8766 (`local.env`).
- Windows: clone separado em `C:\Users\crm\vaultgraph` (com `.venv`), atualiza por `git pull`.
