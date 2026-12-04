"""Contrato back ↔ front: a carga que o Python embute na página (#dados) e serve em /data.json e /graph.json.

Monta um vault SINTÉTICO (nada de vault real: o repo é público), com git de datas fixas, relógio congelado e
mtimes fixos, e gera a carga em dois modos:
    ao_vivo  = meta do modo ao vivo + modelo com histórico git + grafo (com o universo)
    retrato  = meta do retrato + modelo sem histórico (--no-history) + sem grafo (--no-graph)
Junto vão os avisos do SSE (event: versao) do LiveState: recém-subido, pronto e com falha.
O resultado é a fixture do front (web/test/fixtures/contrato.json), validada pelos schemas zod de
web/src/contract/. tests/test_contrato.py confere que o formato que o Python gera hoje é o da fixture.

Regravar a fixture (mudou o formato de propósito):
    cd server && python3 -m tests.contrato --gravar
e ajuste web/src/contract/schema.ts até `cd web && npm test` passar.
"""
import json
import os
import subprocess
import sys
import tempfile

SERVER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIXTURE = os.path.join(os.path.dirname(SERVER), "web", "test", "fixtures", "contrato.json")
RAIZ_FIXA = "/tmp/vault-de-teste"          # o caminho temporário sai trocado por este
HOJE = (2026, 12, 1, 9, 0)                 # relógio congelado (Brasília)
MTIME = 1764590400                         # 2025-12-01T12:00Z: mtime de todo arquivo do vault


def _escreve(base, rel, texto):
    p = os.path.join(base, *rel.split("/"))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(texto)


def _git(repo, *args, data=None):
    env = dict(os.environ, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1",
               GIT_AUTHOR_NAME="teste", GIT_AUTHOR_EMAIL="teste@example.com",
               GIT_COMMITTER_NAME="teste", GIT_COMMITTER_EMAIL="teste@example.com")
    if data:
        env["GIT_AUTHOR_DATE"] = env["GIT_COMMITTER_DATE"] = data
    subprocess.run(["git", "-C", repo, *args], check=True, capture_output=True, env=env)


def _commit(repo, data, msg):
    _git(repo, "add", "-A")
    _git(repo, "commit", "-q", "-m", msg, data=data)


SPEC_LOGIN_V1 = """---
status: rascunho
---
# Login social

**Status:** rascunho
**Data:** 2026-09-20

## Critérios de aceite
- [ ] Google
- [ ] Microsoft
"""

SPEC_LOGIN_V2 = """---
status: em-desenvolvimento
---
# Login social

**Status:** em desenvolvimento — Google pronto, Microsoft em teste
**Data:** 2026-09-20

Decisões em ADR-1 e ADR-3.

## Critérios de aceite
- [x] Google
- [ ] Microsoft

## Fase 2 — contas de escola
- [x] convite por e-mail
- [ ] vínculo com a turma
- [ ] remoção

```
- [ ] caixa dentro de bloco de código não conta
```
"""

SPEC_LOGIN_VIVO = SPEC_LOGIN_V2.replace("- [ ] Microsoft", "- [x] Microsoft")   # editada depois do último commit

SPEC_PAGAMENTOS = """# Pagamentos

**Status:** aprovada

- [ ] boleto
- [ ] cartão
- [x] desenho da tela
"""

SPEC_RELATORIOS = """# Relatórios

Visão geral dos relatórios. Ver [[Painel]].

- [ ] exportar
- [ ] agendar
"""

SPEC_BUSCA = """---
status: arquivado
arquivado_em: 2026-11-20
motivo: "Entregue e documentada no módulo."
substituido_por: "00_Context/modulos/Auth.md"
---
# Busca antiga

**Status:** implementada

- [x] índice
"""

SPEC_RASCUNHO = """# Ideia solta

Sem status nem caixas.
"""

INDEX = """# Índice

## Specs

| Spec | Estado |
|---|---|
| [Login](../01_Specs/login-social.md) | [em desenvolvimento · ~60%] |
| [Pagamentos](../01_Specs/pagamentos-2026-10.md) | [aprovada · não iniciada] |
| [Relatórios](../01_Specs/relatorios-gerenciais.md) | [implementada · no ar] (era `relatorios-antigos`) |

### Arquivadas

| [Busca](../01_Specs/busca-antiga.md) | [arquivada em 2026-11-20] |

## Módulos

- [Auth](modulos/Auth.md)
"""


def montar_vault(tmp):
    """Vault do Obsidian com dois projetos (Alfa_dev = principal, Beta_dev) + memória do agente. Devolve
    (vault do projeto principal, pasta da memória)."""
    v, mem = os.path.join(tmp, "vault"), os.path.join(tmp, "memoria")
    os.makedirs(v)
    _git(v, "init", "-q", "-b", "main")
    A = "Alfa_dev/"
    # ── 1º commit (início do histórico): login em rascunho, relatórios com o nome antigo, nota que vai sumir
    _escreve(v, A + "01_Specs/login-social.md", SPEC_LOGIN_V1)
    _escreve(v, A + "01_Specs/relatorios-antigos.md", SPEC_RELATORIOS)
    _escreve(v, A + "01_Specs/_template.md", "# Modelo\n- [ ] não conta\n")
    _escreve(v, A + "02_Memory/_inbox/2026-10-01-sessao-inicial.md",
             "# Sessão inicial\nComeçou o login-social.\n")
    _escreve(v, A + "04_Anotações/ideias.md", "# Ideias\nTalvez relatorios-gerenciais.\n")
    _commit(v, "2026-10-01T10:00:00-03:00", "início")
    # ── 2º: login avança, pagamentos nasce, a nota da sessão é consolidada (sai do inbox)
    _escreve(v, A + "01_Specs/login-social.md", SPEC_LOGIN_V2)
    _escreve(v, A + "01_Specs/pagamentos-2026-10.md", SPEC_PAGAMENTOS)
    os.remove(os.path.join(v, *(A + "02_Memory/_inbox/2026-10-01-sessao-inicial.md").split("/")))
    _commit(v, "2026-10-15T10:00:00-03:00", "login em desenvolvimento")
    # ── 3º: relatórios renomeada, busca entra já arquivada
    _git(v, "mv", A + "01_Specs/relatorios-antigos.md", A + "01_Specs/relatorios-gerenciais.md")
    _escreve(v, A + "01_Specs/busca-antiga.md", SPEC_BUSCA)
    _commit(v, "2026-11-01T10:00:00-03:00", "relatórios renomeada")

    # ── vivo (fora do git): login com mais uma caixa, spec sem status, índice, ADRs, notas, contexto, anexos
    _escreve(v, A + "01_Specs/login-social.md", SPEC_LOGIN_VIVO)
    _escreve(v, A + "01_Specs/ideia-solta.md", SPEC_RASCUNHO)
    _escreve(v, A + "00_Context/_INDEX.md", INDEX)
    _escreve(v, A + "02_Memory/ADR-001-login-social-2026-09.md",
             "# ADR-001 — Login social\n\n**Data:** 2026-09\n**Status:** Aceito\n**Módulos afetados:** Login Social\n\n"
             "Spec: login-social. Ver [[Auth]].\n")
    _escreve(v, A + "02_Memory/ADR-002-sessao-curta-2026-10.md",
             "---\nstatus: arquivado\n---\n# ADR-002 — Sessão curta\n\n**Data:** 2026-10-02\n"
             "**Status:** Substituído por ADR-003\n**Módulos afetados:** LoginSocial\n")
    _escreve(v, A + "02_Memory/ADR-003-sessao-longa.md",
             "# ADR-003 — Sessão longa 2026-10-15\n\n**Status:** Proposto\n**Módulo:** auth\n\nCita ADR-002.\n")
    _escreve(v, A + "02_Memory/ADR-004-sem-data.md", "# ADR-004 — Sem data\n\n**Status:** Revertido\n")
    _escreve(v, A + "02_Memory/ADR-005-auditoria-2026-11.md",
             "# ADR-005 — Auditoria\n\n**Data:** 2026-11-30\n**Status:** Aceito\n\n"
             "Revisou login-social, pagamentos-2026-10, relatorios-gerenciais, busca-antiga e ideia-solta.\n")
    _escreve(v, A + "02_Memory/ADR-rascunho.md", "# Rascunho de ADR\n\nSem número.\n")
    _escreve(v, A + "02_Memory/_inbox/2026-11-28-sessao-login.md",
             "# Sessão do login\nFechou o Microsoft no login-social. Ver [[Auth]].\n")
    _escreve(v, A + "02_Memory/_inbox/PENDENCIAS-abertas.md", "# Pendências\n- login-social: testes\n")
    ctx = A + "00_Context/"
    _escreve(v, ctx + "Visao.md", "# Visão\n" + "".join(f"- [[{d}]]\n" for d in (
        "Auth", "Sessao", "Tokens", "Painel", "Cobranca", "Faturas", "Botao", "Fluxo", "Termos", "NaoExiste")) +
        "![[diagrama.png]]\n")
    _escreve(v, ctx + "modulos/Auth.md", "---\nstatus: working\n---\n# Auth\n[[Sessao]] [[Tokens]] [[Visao]]\n")
    _escreve(v, ctx + "modulos/Sessao.md", "# Sessão\n[[Auth]] [[Tokens]]\n")
    _escreve(v, ctx + "modulos/Tokens.md", "# Tokens\n[[Auth]] [[Sessao]] `01_Specs/login-social.md`\n")
    _escreve(v, ctx + "modulos/Cobranca.md", "# Cobrança\n[[Faturas]] [[Painel]]\n")
    _escreve(v, ctx + "modulos/Faturas.md", "# Faturas\n[[Cobranca]] [[Painel]]\n")
    _escreve(v, ctx + "Painel.md", "# Painel\n[[Cobranca]] [[Faturas]]\n")
    _escreve(v, ctx + "componentes/Botao.md", "# Botão\n[[Visao]]\n")
    _escreve(v, ctx + "engenharia/Fluxo.md", "# Fluxo\n[[Visao]]\n")
    _escreve(v, ctx + "Antigo.md", "---\nstatus: arquivado\n---\n# Antigo\nNinguém mais liga aqui.\n")
    _escreve(v, ctx + "Solto.md", "# Solto\nNinguém liga aqui.\n")
    _escreve(v, ctx + "IlhaA.md", "# Ilha A\n[[IlhaB]]\n")
    _escreve(v, ctx + "IlhaB.md", "# Ilha B\n[[IlhaA]]\n")
    _escreve(v, ctx + "diagrama.png", "png de mentira")
    _escreve(v, ctx + "foto.jpg", "jpg que ninguém cita")
    _escreve(v, A + "03_Glossary/Termos.md", "# Termos\n[[Visao]]\n")
    _escreve(v, A + "CLAUDE.md", "# Alfa\nEntrada: [[Visao]] e [[_INDEX]].\n")
    _escreve(v, "Beta_dev/01_Specs/onboarding.md", "# Onboarding\n**Status:** rascunho\n- [ ] boas-vindas\n")
    _escreve(v, "Beta_dev/02_Memory/ADR-001-inicio-2026-11.md", "# ADR-001 — Início\n**Data:** 2026-11-03\n**Status:** Aceito\n")
    _escreve(v, "Beta_dev/00_Context/Guia.md", "# Guia\n[[onboarding]]\n")
    _escreve(v, "LEIA-ME.md", "# Vault\nProjetos: [[Alfa_dev/CLAUDE]].\n")
    _escreve(v, ".obsidian/graph.json", json.dumps({"colorGroups": [
        {"query": "path:Alfa_dev", "color": {"a": 1, "rgb": 15105570}},
        {"query": "path:\"Beta_dev/\"", "color": {"a": 1, "rgb": 5592575}},
        {"query": "tag:#sem-cor"}]}))
    _escreve(mem, "MEMORY.md", "# Memória\n- 001 login social\n- [Auth](Auth.md) [[Auth]]\n")
    _escreve(mem, "adrs-auth.md", "# ADRs de auth\n- 003 sessão longa\n")
    _escreve(tmp, "local.modules.json", json.dumps({"aliases": {"auth": "Authentication"}}))
    for base in (v, mem):
        for d, _dirs, nomes in os.walk(base):
            if ".git" not in d.split(os.sep):
                for n in nomes:
                    os.utime(os.path.join(d, n), (MTIME, MTIME))
    return os.path.join(v, "Alfa_dev"), mem


GERADOR = r"""
import datetime as _dt, json, sys
from secondbrain import config, obsidian, render
from secondbrain.model import graph_model, status
FIXO = _dt.datetime(*json.loads(sys.argv[1]), tzinfo=config.TZ)
class Relogio(_dt.datetime):
    @classmethod
    def now(cls, tz=None):
        return FIXO if tz else FIXO.replace(tzinfo=None)
status.datetime = graph_model.datetime = Relogio
obsidian.no_wsl = lambda: False
vivo = status.build_model(False)
grafo, estado, msg = graph_model.build_graph_safe(config.VAULT)
assert estado == "pronto", (estado, msg)
for m in (vivo, grafo):
    m["versao"], m["instancia"] = 1, "fixture"
meta = {"modo": "ao-vivo", "instancia": "fixture", "grafo_estado": "pronto", "grafo_msg": None}
ao_vivo = json.loads(render.boot_json(render.embed_json(vivo), render.embed_json(grafo), meta))
retrato = json.loads(render.boot_json(render.embed_json(status.build_model(True)), "null",
                                      {"modo": "retrato", "grafo_estado": "ausente", "grafo_msg": None}))
# aviso do SSE (event: versao), do LiveState de verdade: servidor recém-subido (nada publicado), tudo pronto e
# falha (status e grafo com erro) — os campos que podem vir nulos aparecem nos dois casos
from secondbrain.live import state as live_state
live_state.datetime = Relogio
st = live_state.LiveState(None, False, False)
st.instancia = "fixture"
avisos = [st.payload()]
st.publish_status(json.loads(json.dumps(vivo)), 0.0)
st.publish_graph(json.loads(json.dumps(grafo)), 0.0)
avisos.append(st.payload())
st.set_status_error("OSError: vault fora do ar")
st.set_graph_state("erro", "MemoryError: grafo grande demais")
avisos.append(st.payload())
sys.stdout.write(json.dumps({"ao_vivo": ao_vivo, "retrato": retrato, "avisos": avisos}, ensure_ascii=False))
"""


def _normaliza(x):
    if isinstance(x, dict):
        return {k: (0.0 if k == "tempo_s" else _normaliza(v)) for k, v in x.items()}
    if isinstance(x, list):
        return [_normaliza(v) for v in x]
    return x


def gerar():
    """A carga dos dois modos, sobre um vault sintético novo (dict, caminhos e tempos normalizados)."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp = os.path.realpath(tmp)
        vault, mem = montar_vault(tmp)
        env = dict(os.environ, VAULT_PANEL_VAULT=vault, VAULT_PANEL_MEMORY=mem,
                   VAULT_PANEL_REPO=os.path.dirname(vault), VAULT_PANEL_REPO_VAULT="Alfa_dev",
                   VAULT_PANEL_MODULES=os.path.join(tmp, "local.modules.json"),
                   VAULT_PANEL_EXCLUDE="", VAULT_PANEL_EXCLUDE_KEEP="", PYTHONHASHSEED="0",
                   GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
        r = subprocess.run([sys.executable, "-c", GERADOR, json.dumps(HOJE)], cwd=SERVER, env=env,
                           capture_output=True, text=True, encoding="utf-8")
        if r.returncode != 0:
            raise RuntimeError("gerador da fixture falhou:\n" + r.stderr[-3000:])
        texto = r.stdout
        for forma in (tmp, json.dumps(tmp)[1:-1]):   # caminho cru e escapado no JSON (barras do Windows)
            texto = texto.replace(forma, RAIZ_FIXA)
        return _normaliza(json.loads(texto))


def forma(x, caminho="$", out=None):
    """Conjunto de (caminho, tipo) da carga: chaves e tipos, sem valores. Lista vira [] com a união dos itens;
    dict de chaves que são dados (status, tipo de nó) vira {*}."""
    out = set() if out is None else out
    if isinstance(x, dict):
        dinamico = caminho.endswith(("_por_status", "por_tipo", "notas_por_tipo"))
        for k, v in x.items():
            forma(v, f"{caminho}.{{*}}" if dinamico else f"{caminho}.{k}", out)
        out.add((caminho, "object"))
    elif isinstance(x, list):
        out.add((caminho, "array"))
        for v in x:
            forma(v, caminho + "[]", out)
    else:
        nome = {bool: "boolean", int: "integer", float: "number", str: "string", type(None): "null"}[type(x)]
        out.add((caminho, nome))
    return out


def main():
    dados = gerar()
    if "--gravar" in sys.argv:
        os.makedirs(os.path.dirname(FIXTURE), exist_ok=True)
        with open(FIXTURE, "w", encoding="utf-8", newline="\n") as f:
            json.dump(dados, f, ensure_ascii=False, indent=1)
            f.write("\n")
        print(f"gravada: {FIXTURE} ({os.path.getsize(FIXTURE) // 1024} KB, {len(forma(dados))} caminhos)")
    else:
        json.dump(dados, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
