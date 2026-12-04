// @vitest-environment happy-dom
// Motor do mapa (src/graph/motor.ts): montagem, recorte aplicado (visíveis, ligações, órfãos, anéis, círculos),
// seleção, simulação e as forças de cada vista, com ganchos falsos no lugar do universo e da tela.
// Execução: cd web && npx vitest run test/motor.test.ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Grafo } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
type Motor = typeof import('../src/graph/motor')
type Config = typeof import('../src/graph/config')
type Cores = typeof import('../src/graph/cores')
let M: Motor, C: Config, Cr: Cores
const g = {
  desenhar: vi.fn(), escolher: vi.fn(() => null), enquadrar: vi.fn(), giro: () => 0, abaAberta: vi.fn(() => true),
  aoMontar: vi.fn(), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}

beforeAll(async () => {
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  document.body.appendChild(s)
  M = await import('../src/graph/motor')
  C = await import('../src/graph/config')
  Cr = await import('../src/graph/cores')
  M.registrarMotor(g)
  M.registrarUniverso(g)
  M.gBuild()
})
beforeEach(() => { vi.clearAllMocks(); C.GF.vista = 'livre'; C.GF.q = ''; C.GF.cit = false; Cr.PJ_OFF.clear() })

const U = (fixture.ao_vivo.grafo as Grafo).universo!

describe('montagem e recorte aplicado', () => {
  it('monta o universo e avisa o universo', () => {
    expect(M.G!.nodes.length).toBe(U.nos.length)
    M.gBuild()
    expect(g.aoMontar).toHaveBeenCalledOnce()
    expect(Cr.pjLista().map(x => x.p)).toEqual(expect.arrayContaining(['Beta_dev']))   // cores padrão refeitas
  })
  it('sem citações: só ligações explícitas; órfão = visível sem ligação visível', () => {
    M.gApply(0)
    expect(M.gVN.length).toBe(U.nos.length)
    expect(M.gVL.every(l => l.ex)).toBe(true)
    const ligados = new Set(M.gVL.flatMap(l => [l.source.i, l.target.i]))
    for (const n of M.G!.nodes) expect(n.orf).toBe(!ligados.has(n.i))
    for (const n of M.G!.nodes) expect(n.vd).toBe(M.gVL.filter(l => l.source === n || l.target === n).length)
    expect(g.aoRecortar).toHaveBeenCalledOnce()
    expect(g.desenhar).toHaveBeenCalled()
  })
  it('com citações entram as ligações de citação', () => {
    M.gApply(0); const sem = M.gVL.length
    C.GF.cit = true; M.gApply(0)
    expect(M.gVL.length).toBe(U.arestas.length)
    expect(M.gVL.length).toBeGreaterThan(sem)
  })
  it('vistas planas não têm órfãos; Camadas calcula os anéis, Projetos os círculos', () => {
    C.GF.vista = 'camadas'; M.gApply(0)
    expect(M.G!.nodes.some(n => n.orf)).toBe(false)
    expect(M.CAM.reduce((s, c) => s + c.n, 0)).toBe(M.gVN.length)
    C.GF.vista = 'projetos'; M.gApply(0)
    expect([...M.PJC.keys()].sort()).toEqual(['(raiz)', 'Alfa_dev', 'Beta_dev', 'memoria-agente'])
  })
  it('projeto oculto na legenda sai do mapa', () => {
    Cr.PJ_OFF.add('Beta_dev'); M.gApply(0)
    expect(M.gVN.some(n => n.projeto === 'Beta_dev')).toBe(false)
  })
  it('recorte novo (fit) faz a seleção deixar de apagar o resto', () => {
    M.selecionarNo('Alfa_dev/00_Context/Visao.md')
    expect([M.gSel, M.gSelDim]).toEqual(['Alfa_dev/00_Context/Visao.md', true])
    M.gApply(0, true)
    expect(M.gSelDim).toBe(false)
    expect(M.selecionarNo('nao-existe.md')).toBeNull()
    expect(M.gSel).toBeNull()
  })
})

describe('simulação', () => {
  beforeAll(() => {
    const area = document.body.appendChild(document.createElement('div'))
    M.iniciarCanvas(area.appendChild(document.createElement('canvas')), area)
  })
  it('a física recebe os visíveis que não são órfãos e as ligações visíveis', () => {
    M.gApply(0)
    expect(M.gSim!.nodes().length).toBe(M.gVN.filter(n => !n.orf).length)
  })
  it('forças da vista: Camadas liga anel e parede; Livre volta ao centro do Obsidian', () => {
    C.GF.vista = 'camadas'; M.forcasDaVista()
    expect(M.gSim!.force('cam')).toBeTruthy(); expect(M.gSim!.force('parede')).toBeTruthy(); expect(M.gSim!.force('circ')).toBeFalsy()
    C.GF.vista = 'projetos'; M.forcasDaVista()
    expect(M.gSim!.force('circ')).toBeTruthy(); expect(M.gSim!.force('cam')).toBeFalsy()
    C.GF.vista = 'livre'; M.forcasDaVista()
    expect(M.gSim!.force('cam') || M.gSim!.force('parede') || M.gSim!.force('circ')).toBeFalsy()
  })
  it('aba fechada: o aquecimento espera e a simulação roda quando a aba volta', () => {
    M.gSim!.alpha(0); M.gPause()          // assentada e parada
    g.abaAberta.mockReturnValue(false)
    M.gKick(0.5)
    expect(M.gSim!.alpha()).toBe(0)
    g.abaAberta.mockReturnValue(true)
    M.gResume()
    expect(M.gSim!.alpha()).toBeGreaterThanOrEqual(0.5)
    M.gPause()
  })
})
