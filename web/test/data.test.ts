// @vitest-environment happy-dom
// @vitest-environment-options {"url": "http://127.0.0.1:8766/"}
// Dados e modo ao vivo (src/data/): carga embutida, índices, grafo da tela, projeto e o protocolo do SSE, com
// EventSource e fetch falsos sobre a fixture do contrato (modo ao vivo, versão 1 de status e grafo).
// Execução: cd web && npm test
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Grafo, Status, Versao } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const BOOT = fixture.ao_vivo as { status: Status; grafo: Grafo }

type Dados = typeof import('../src/data/status')
type Gr = typeof import('../src/data/grafo')
type Pj = typeof import('../src/data/projeto')
type Av = typeof import('../src/data/aoVivo')
let dados: Dados, gr: Gr, pj: Pj, av: Av

beforeAll(async () => {
  localStorage.setItem('vault-panel:projeto', 'Beta_dev')
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(BOOT)
  document.body.appendChild(s)
  dados = await import('../src/data/status')   // os módulos leem o #dados ao carregar
  gr = await import('../src/data/grafo')
  pj = await import('../src/data/projeto')
  av = await import('../src/data/aoVivo')
})

describe('status e índices', () => {
  it('índices da carga embutida', () => {
    expect(dados.D).toEqual(BOOT.status)
    expect(dados.HOJE).toBe(BOOT.status.hoje)
    expect(dados.SPEC.size).toBe(BOOT.status.specs.length)
    expect([...dados.ADR.keys()]).toEqual(BOOT.status.adrs.map(a => a.id))
  })
  it('módulos por número de ADRs, sem o "(sem módulo)", top 6 (as séries do design system)', () => {
    const st = structuredClone(BOOT.status)
    const base = st.adrs[0]
    st.adrs = [...'abcdefghij'].flatMap((m, i) => Array.from({ length: 10 - i }, (_, k) => ({ ...base, id: m + k, modulo: m })))
    st.adrs.push({ ...base, id: 'x', modulo: '(sem módulo)' })
    const ix = dados.indexar(st)
    expect(ix.MOD_RANK).toEqual([...'abcdefghij'])
    expect(ix.TOP_GERAL).toEqual([...'abcdef'])
    expect(ix.MOD_COUNT.get('a')).toBe(10)
    expect(ix.MOD_COUNT.has('(sem módulo)')).toBe(false)
  })
  it('setStatus troca o que os importadores leem (binding vivo)', () => {
    const novo = { ...structuredClone(BOOT.status), hoje: '2030-01-01' }
    dados.setStatus(novo)
    expect([dados.D, dados.HOJE]).toEqual([novo, '2030-01-01'])
    dados.setStatus(BOOT.status)
  })
})

describe('grafo da tela', () => {
  it('mostra o universo, mas guarda a versão do /graph.json de cima', () => {
    expect(gr.GR).toEqual(BOOT.grafo.universo)
    expect(gr.GR_VERSAO).toEqual({ versao: 1, instancia: 'fixture' })
    expect(gr.GR_EST).toBe('pronto')
  })
  it('spec ↔ nó no universo leva a pasta do projeto', () => {
    const p = BOOT.status.projeto
    expect(gr.specGid('login')).toBe(p + '/01_Specs/login.md')
    expect(gr.nodeSpecSlug({ id: p + '/01_Specs/login.md' })).toBe('login')
    expect(gr.nodeSpecSlug({ id: 'Outro_dev/01_Specs/login.md' })).toBeNull()
    expect(gr.nodeSpecSlug({ id: p + '/01_Specs/sub/x.md' })).toBeNull()
  })
  it('estado do recálculo: só avisa quando muda', () => {
    expect(gr.setEstadoDoGrafo('pronto', null)).toBe(false)
    expect(gr.setEstadoDoGrafo('erro', 'falhou')).toBe(true)
    expect([gr.GR_EST, gr.GR_MSG]).toEqual(['erro', 'falhou'])
    gr.setEstadoDoGrafo('pronto')
  })
})

describe('projeto aberto', () => {
  it('a escolha guardada vira ?projeto=; o principal, não', () => {
    expect(pj.BASE_PROJ).toBe(BOOT.status.projeto)
    expect(pj.projUrl()).toBe('data.json?projeto=Beta_dev')
    pj.setProj(pj.BASE_PROJ)
    expect(pj.projUrl()).toBe('data.json')
    expect(localStorage.getItem('vault-panel:projeto')).toBe(pj.BASE_PROJ)
  })
})

// ── protocolo do modo ao vivo ──────────────────────────────────────────────────────────────────────────
class FonteFalsa {
  static todas: FonteFalsa[] = []
  readyState = 1
  onerror: (() => void) | null = null
  fechada = false
  ouvintes: Record<string, ((ev: { data?: string }) => void)[]> = {}
  constructor(public url: string) { FonteFalsa.todas.push(this) }
  addEventListener(tipo: string, f: (ev: { data?: string }) => void) { (this.ouvintes[tipo] ||= []).push(f) }
  close() { this.fechada = true }
  emite(tipo: string, dado?: unknown) { for (const f of this.ouvintes[tipo] || []) f({ data: dado === undefined ? undefined : JSON.stringify(dado) }) }
}

describe('modo ao vivo', () => {
  let agora = 0, pedidos: string[] = [], respostas: Record<string, unknown> = {}
  let soltar: (() => void) | null = null, segurar = false
  const timers: { f: () => void; ms: number }[] = [], relogio: (() => void)[] = []
  const g = {
    aplicarStatus: vi.fn((st: Status) => dados.setStatus(st)),
    aplicarGrafo: vi.fn((x: Grafo) => gr.setGrafo(x)),
    estadoDoGrafoMudou: vi.fn(), piscar: vi.fn(), mudou: vi.fn(), ocupacaoMudou: vi.fn(),
  }
  const fonte = () => FonteFalsa.todas.at(-1)!
  const aviso = (v: Partial<Versao> = {}): Versao => ({
    instancia: 'fixture', versao_status: 1, versao_grafo: 1, grafo_estado: 'pronto', grafo_msg: null,
    gerado_em: null, grafo_gerado_em: null, status_erro: null, status_erro_em: null, ...v,
  })
  const espera = () => new Promise(r => setTimeout(r, 0))

  beforeAll(() => {
    av.registrar(g, {
      buscar: async url => {
        pedidos.push(url)
        if (segurar) await new Promise<void>(r => { soltar = r })
        return { ok: true, json: async () => structuredClone(respostas[url]) }
      },
      EventSource: FonteFalsa as never,
      agora: () => agora,
      depois: (f, ms) => timers.push({ f, ms }),
      aCada: f => relogio.push(f),
    })
    av.iniciar()
  })
  beforeEach(() => {
    pedidos = []; segurar = false; vi.clearAllMocks()
    dados.setStatus(BOOT.status); gr.setGrafo(BOOT.grafo)
    respostas = {
      'data.json': { ...structuredClone(BOOT.status), versao: 2, gerado_em: '2026-12-01T09:05:00-03:00' },
      'graph.json': { ...structuredClone(BOOT.grafo), versao: 2 },
    }
  })

  it('aviso com as versões que a página já tem não busca nada (nem o grafo do universo)', async () => {
    fonte().emite('versao', aviso())
    await espera()
    expect(pedidos).toEqual([])
    expect(av.conexao).toBe('ao-vivo')
    expect(av.ultimoAviso?.versao_status).toBe(1)
    expect(g.mudou).toHaveBeenCalled()
  })

  it('status novo: busca o /data.json, aplica e pisca', async () => {
    fonte().emite('versao', aviso({ versao_status: 2 }))
    await espera()
    expect(pedidos).toEqual(['data.json'])
    expect(g.aplicarStatus).toHaveBeenCalledOnce()
    expect(dados.D.versao).toBe(2)
    expect(g.piscar).toHaveBeenCalledWith('s')
    expect(g.ocupacaoMudou).toHaveBeenCalledTimes(2)
    expect(av.ocupado()).toBe(false)
  })

  it('grafo novo: busca o /graph.json e guarda a versão dele', async () => {
    fonte().emite('versao', aviso({ versao_grafo: 2 }))
    await espera()
    expect(pedidos).toEqual(['graph.json'])
    expect(gr.GR_VERSAO.versao).toBe(2)
    fonte().emite('versao', aviso({ versao_grafo: 2 }))
    await espera()
    expect(pedidos).toEqual(['graph.json'])   // já tem: não busca de novo
  })

  it('aviso no meio de uma busca não abre outra: confere quando ela acaba', async () => {
    segurar = true
    fonte().emite('versao', aviso({ versao_status: 2 }))
    fonte().emite('versao', aviso({ versao_status: 2 }))
    expect(av.ocupado()).toBe(true)
    await espera()
    expect(pedidos).toEqual(['data.json'])
    segurar = false; soltar!()
    await espera(); await espera()
    expect(pedidos).toEqual(['data.json'])   // a conferência viu que já está na versão 2
    expect(av.ocupado()).toBe(false)
  })

  it('status igual de outro projeto não redesenha; forçado, sim', async () => {
    respostas['data.json'] = structuredClone(BOOT.status)
    await av.buscar('s')
    expect(g.aplicarStatus).not.toHaveBeenCalled()
    await av.buscar('s', true)
    expect(g.aplicarStatus).toHaveBeenCalledOnce()
  })

  it('estado do recálculo vem no aviso', async () => {
    fonte().emite('versao', aviso({ grafo_estado: 'recalculando' }))
    expect(gr.GR_EST).toBe('recalculando')
    expect(g.estadoDoGrafoMudou).toHaveBeenCalledOnce()
    fonte().emite('versao', aviso({ grafo_estado: 'pronto' }))
  })

  it('erro: reconectando; navegador desistiu (CLOSED): recria depois de 3 s', () => {
    const f = fonte()
    f.readyState = 0; f.onerror!()
    expect(av.conexao).toBe('reconectando')
    expect(timers).toEqual([])
    f.readyState = 2; f.onerror!()
    expect(timers.at(-1)?.ms).toBe(av.RECRIAR_MS)
    timers.pop()!.f()
    expect(f.fechada).toBe(true)
    expect(fonte()).not.toBe(f)
    fonte().emite('ping')
    expect(av.conexao).toBe('ao-vivo')
  })

  it('conexão muda (sem ping por 45 s): o relógio derruba e refaz', () => {
    const f = fonte()
    agora = 1000; f.emite('ping')
    agora += av.SEM_PING_MS; relogio[0]()
    expect(fonte()).toBe(f)
    agora += 1; relogio[0]()
    expect([f.fechada, av.conexao]).toEqual([true, 'reconectando'])
    expect(fonte()).not.toBe(f)
  })

  it('em outro projeto, cada ping confere o status dele', async () => {
    pj.setProj('Beta_dev')
    fonte().emite('ping')
    await espera()
    expect(pedidos).toEqual(['data.json?projeto=Beta_dev'])
    pj.setProj(pj.BASE_PROJ)
  })
})
