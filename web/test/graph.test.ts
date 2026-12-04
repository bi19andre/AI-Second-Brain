// @vitest-environment happy-dom
// Grafo (src/graph/ e src/lib/prefs): preferências, tipo e camada de cada doc, modelo, recorte, anéis, círculos,
// forças próprias e nós fixados, sobre o universo da fixture do contrato (vault sintético: 37 nós, 2 projetos).
// Execução: cd web && npm test
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Grafo } from '../src/contract/schema'
import { prefEscolha, prefGet, prefGetF, prefJson, prefSet } from '../src/lib/prefs'
import { CAMADAS, CAM_GAP, GF } from '../src/graph/config'
import { cosHash, gCamada, gCamadasCalc, gCirculosCalc, gCompute, gConjIds, gIsoSet, gTk, montarModelo, type Modelo, type NoG } from '../src/graph/modelo'
import { gForcaCirculos, gForcaProjetos, gParedeCamadas, linkStr } from '../src/graph/forcas'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const U = (fixture.ao_vivo.grafo as Grafo).universo!
const GF0 = structuredClone(GF)
afterEach(() => { Object.assign(GF, structuredClone(GF0)); localStorage.clear() })
const modelo = () => montarModelo(structuredClone(U), null)
const ids = (G: Modelo, vis: boolean[]) => G.nodes.filter(n => vis[n.i]).map(n => n.id)

describe('preferências', () => {
  it('número preso no intervalo; inválido ou ausente = padrão', () => {
    prefSet('k', 99); expect(prefGet('k', 5, 0, 10)).toBe(10)
    prefSet('k', 'x'); expect(prefGet('k', 5, 0, 10)).toBe(5)
    prefSet('f', '0.25'); expect(prefGetF('f', 1, 0, 1)).toBe(0.25)
    expect(prefGet('nada', 3, 0, 9)).toBe(3)
  })
  it('escolha fora da lista e JSON quebrado caem no padrão', () => {
    prefSet('v', 'camadas'); expect(prefEscolha('v', ['livre', 'camadas'], 'livre')).toBe('camadas')
    prefSet('v', 'outra'); expect(prefEscolha('v', ['livre', 'camadas'], 'livre')).toBe('livre')
    prefSet('j', '{quebrado'); expect(prefJson('j')).toBeNull()
  })
})

describe('tipo e camada do doc', () => {
  it('spec = 1º nível de 01_Specs sem o _template, também no universo (com a pasta do projeto)', () => {
    expect(gTk({ tipo: 'spec', id: '01_Specs/login.md' })).toBe('spec')
    expect(gTk({ tipo: 'spec', id: 'Alfa_dev/01_Specs/login.md', projeto: 'Alfa_dev' })).toBe('spec')
    expect(gTk({ tipo: 'spec', id: 'Alfa_dev/01_Specs/_template.md', projeto: 'Alfa_dev' })).toBe('spec_aux')
    expect(gTk({ tipo: 'spec', id: 'Alfa_dev/01_Specs/email/boas-vindas.md', projeto: 'Alfa_dev' })).toBe('spec_aux')
    expect(gTk({ tipo: 'adr', id: 'Alfa_dev/02_Memory/ADR-001.md' })).toBe('adr')
  })
  it('no modelo do universo da fixture: 6 specs e o _template como auxiliar', () => {
    const G = modelo()
    expect(G.nodes.filter(n => n.tk === 'spec').length).toBe(6)
    expect(G.byId.get('Alfa_dev/01_Specs/_template.md')!.tk).toBe('spec_aux')
    expect(G.byId.get('Alfa_dev/01_Specs/login-social.md')!.grp).toBe('spec')
  })
  it('camada pela pasta em qualquer nível, CLAUDE.md e MEMORY.md', () => {
    expect(gCamada({ id: 'X/01_Specs/a.md', tipo: 'outro' })).toBe(0)
    expect(gCamada({ id: 'BI19_dev/geo/00_Context/a.md', tipo: 'outro' })).toBe(1)
    expect(gCamada({ id: 'X/CLAUDE.md', tipo: 'outro' })).toBe(1)
    expect(gCamada({ id: 'memoria/MEMORY.md', tipo: 'outro' })).toBe(2)
    expect(gCamada({ id: 'X/03_QA/print.png', tipo: 'anexo' })).toBe(3)
    expect(gCamada({ id: 'LEIA-ME.md', tipo: 'outro' })).toBe(4)
  })
  it('hash estável em [0, 1) e diferente por sal', () => {
    expect(cosHash('Alfa_dev/x.md', 7)).toBe(cosHash('Alfa_dev/x.md', 7))
    expect(cosHash('Alfa_dev/x.md', 7)).not.toBe(cosHash('Alfa_dev/x.md', 31))
    for (let i = 0; i < 200; i++) { const v = cosHash('n' + i); expect(v >= 0 && v < 1).toBe(true) }
  })
})

describe('modelo', () => {
  it('nós, ligações e vizinhança sem direção', () => {
    const G = modelo()
    expect(G.nodes.length).toBe(U.nos.length)
    expect(G.links.length).toBe(U.arestas.length)
    for (const l of G.links) { expect(G.adj[l.source.i].has(l.target.i)).toBe(true); expect(G.adj[l.target.i].has(l.source.i)).toBe(true) }
    expect(G.prRank.get(G.byPr[0].id)).toBe(1)
  })
  it('posição inicial determinística; nó que já existia mantém a sua', () => {
    const a = modelo(), b = modelo()
    expect(a.nodes.map(n => [n.x, n.y])).toEqual(b.nodes.map(n => [n.x, n.y]))
    a.nodes[0].x = 123; a.nodes[0].y = -4
    const c = montarModelo(structuredClone(U), a.byId)
    expect([c.nodes[0].x, c.nodes[0].y]).toEqual([123, -4])
  })
  it('assinatura muda com a estrutura, não com as métricas', () => {
    const sig = modelo().sig
    const metr = structuredClone(U); metr.nos[0].pagerank = 0.9
    expect(montarModelo(metr, null).sig).toBe(sig)
    const est = structuredClone(U); est.arestas.push([0, 1, 1])
    expect(montarModelo(est, null).sig).not.toBe(sig)
  })
})

describe('recorte', () => {
  const sem = new Set<string>()
  it('sem filtro: tudo, menos ADR órfão quando desligado', () => {
    const G = modelo()
    expect(gCompute(G, U.metricas, [], sem).vis.every(Boolean)).toBe(true)
    GF.orfaos = false
    const r = gCompute(G, U.metricas, [], sem)
    expect(ids(G, r.vis)).not.toContain('Alfa_dev/02_Memory/ADR-005-auditoria-2026-11.md')
    expect(ids(G, r.vis)).toContain('Alfa_dev/02_Memory/ADR-003-sessao-longa.md')
  })
  it('busca sem acento leva os vizinhos, que ficam fora da base', () => {
    const G = modelo()
    GF.q = 'visao'
    const r = gCompute(G, U.metricas, [], sem)
    expect(r.recorte).toBe(true)
    expect(ids(G, r.base)).toEqual(['Alfa_dev/00_Context/Visao.md'])
    const viz = [...G.adj[G.byId.get('Alfa_dev/00_Context/Visao.md')!.i]].map(i => G.nodes[i].id)
    expect(ids(G, r.vis).sort()).toEqual(['Alfa_dev/00_Context/Visao.md', ...viz].sort())
    GF.viz = false
    expect(ids(G, gCompute(G, U.metricas, [], sem).vis)).toEqual(['Alfa_dev/00_Context/Visao.md'])
  })
  it('tipo, anexos desligados e projeto oculto são filtro duro', () => {
    const G = modelo()
    GF.tipo = 'spec'; GF.viz = false
    expect(gCompute(G, U.metricas, [], sem).vis.filter(Boolean).length).toBe(6)
    GF.tipo = ''; GF.anexos = false
    expect(G.nodes.filter(n => gCompute(G, U.metricas, [], sem).vis[n.i] && n.tipo === 'anexo')).toEqual([])
    GF.anexos = true
    const r = gCompute(G, U.metricas, [], new Set(['Beta_dev']))
    expect(ids(G, r.vis).some(id => id.startsWith('Beta_dev/'))).toBe(false)
  })
  it('conjunto escolhido mostra até o ADR órfão', () => {
    const G = modelo()
    GF.orfaos = false; GF.conj = 'adrs_nunca_citados'; GF.viz = false
    const r = gCompute(G, U.metricas, [], sem)
    expect(ids(G, r.base).sort()).toEqual([...gConjIds('adrs_nunca_citados', G, U.metricas)].filter(id => G.byId.has(id)).sort())
  })
  it('isolamento: 1 salto na base, o 2º esmaecido; doc que sumiu sai da pilha', () => {
    const G = modelo(), alvo = G.byId.get('Alfa_dev/00_Context/modulos/Auth.md')!
    GF.isoProf = 2
    const iso = ['sumiu.md', alvo.id]
    const r = gCompute(G, U.metricas, iso, sem)
    const d = gIsoSet(G, alvo, 2)
    expect(r.recorte).toBe(true)
    expect(ids(G, r.vis).length).toBe(d.size)
    expect(ids(G, r.base).length).toBe([...d.values()].filter(x => x <= 1).length)
    const iso2 = ['a.md', 'sumiu.md']
    gCompute(G, U.metricas, iso2, sem)
    expect(iso2).toEqual([])
  })
  it('comunidade que sumiu volta para nenhuma', () => {
    const G = modelo()
    GF.com = 999
    expect(gCompute(G, U.metricas, [], sem).vis.every(Boolean)).toBe(true)
    expect(GF.com).toBeNull()
  })
})

describe('anéis e círculos', () => {
  it('anéis encostados com folga, camada vazia sem largura, raio-alvo dentro do anel', () => {
    const G = modelo()
    const vis = G.nodes.filter(n => n.cam !== 3)   // sem QA
    const CAM = gCamadasCalc(vis)
    expect(CAM.map(c => c.l)).toEqual(CAMADAS.map(c => c.l))
    expect(CAM[3].rout - CAM[3].rin).toBe(0)
    expect(CAM[1].rin).toBeCloseTo(CAM[0].rout + CAM_GAP)
    for (const n of vis) { const c = CAM[n.cam]; expect(n.camR! >= c.rin - 1e-9 && n.camR! <= c.rout + 1e-9).toBe(true) }
  })
  it('círculo de projeto mantém centro e não passa da parede', () => {
    const G = modelo()
    const um = gCirculosCalc(G.nodes, new Map())
    expect([...um.keys()].sort()).toEqual(['(raiz)', 'Alfa_dev', 'Beta_dev', 'memoria-agente'])
    um.get('Alfa_dev')!.x = 50; um.get('Alfa_dev')!.R = 1e6
    const dois = gCirculosCalc(G.nodes, um)
    expect(dois.get('Alfa_dev')!.x).toBe(50)
    expect(dois.get('Alfa_dev')!.R).toBe(dois.get('Alfa_dev')!.Rmax)
  })
})

describe('forças próprias', () => {
  const no = (o: Partial<NoG>) => ({ id: 'n', x: 0, y: 0, vx: 0, vy: 0, cam: 0, ...o }) as NoG
  it('força da ligação divide pelo nó com menos ligações', () => {
    GF.lf = 0.6
    expect(linkStr({ source: no({ vd: 3 }), target: no({ vd: 10 }), ex: true })).toBeCloseTo(0.2)
  })
  it('parede do anel: o passo para na borda; fixado não é tocado', () => {
    const fora = no({ x: 90, vx: 30 }), preso = no({ x: 90, vx: 30, fx: 90 })
    const f = gParedeCamadas(() => [{ l: 'A', n: 2, rin: 10, rout: 100 }])
    f.initialize!([fora, preso], Math.random)
    f(1)
    expect(Math.hypot(fora.x! + fora.vx!, fora.y! + fora.vy!)).toBeCloseTo(99)
    expect(preso.vx).toBe(30)
  })
  it('separação dos projetos: desligada não mexe; ligada afasta os dois', () => {
    const a = no({ id: 'a', x: -1, projeto: 'A' }), b = no({ id: 'b', x: 1, projeto: 'B' })
    const f = gForcaProjetos(); f.initialize!([a, b], Math.random)
    GF.sep = 0; f(1); expect([a.vx, b.vx]).toEqual([0, 0])
    GF.sep = 1; f(1); expect(a.vx! < 0 && b.vx! > 0).toBe(true)
  })
  it('vista Projetos: doc não passa da parede do seu círculo', () => {
    GF.vista = 'projetos'
    const longe = no({ id: 'l', x: 500, vx: 100, projeto: 'A' }), perto = no({ id: 'p', x: 0, projeto: 'A' })
    const PJC = gCirculosCalc([longe, perto], new Map())
    const f = gForcaCirculos(() => PJC); f.initialize!([longe, perto], Math.random)
    f(0)
    const g = PJC.get('A')!
    expect(Math.hypot(longe.x! + longe.vx! - (g.x + g.vx!), longe.y! + longe.vy! - (g.y + g.vy!))).toBeCloseTo(g.Rmax - 1)
  })
})

describe('nós fixados', () => {
  it('lê só as posições válidas, prende no modelo e conta só os que existem', async () => {
    localStorage.setItem('vault-panel:fixados', JSON.stringify({
      'Alfa_dev/00_Context/Visao.md': [10, 20], 'some.md': [1, 2], 'ruim.md': [1, 'x'], 'curto.md': [1],
    }))
    const { vi } = await import('vitest'); vi.resetModules()
    const fx = await import('../src/graph/fixados')
    expect([...fx.PIN.keys()].sort()).toEqual(['Alfa_dev/00_Context/Visao.md', 'some.md'])
    const G = modelo()
    fx.pinAplicar(G)
    const n = G.byId.get('Alfa_dev/00_Context/Visao.md')!
    expect([n.x, n.y, n.fx, n.fy]).toEqual([10, 20, 10, 20])
    expect(fx.pinConta(G)).toBe(1)
    fx.PIN.delete('some.md'); fx.pinSave()
    expect(Object.keys(JSON.parse(localStorage.getItem('vault-panel:fixados')!))).toEqual(['Alfa_dev/00_Context/Visao.md'])
  })
})
