// @vitest-environment happy-dom
// Painel do nó em React (src/panels/PainelDoNo.tsx), nome das comunidades (src/graph/comunidades.ts) e o pacote de
// contexto (src/lib/pacote.ts): dicas sem seleção, selos, grau e PageRank, ações, vizinhos ordenados por PageRank,
// nó fora do recorte, e a cópia do pacote, sobre o universo da fixture montado no motor com ganchos falsos.
// Execução: cd web && npx vitest run test/painelDoNo.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
type Motor = typeof import('../src/graph/motor')
let M: Motor, C: typeof import('../src/graph/config'), I: typeof import('../src/panels/ilhas')
let render: (n: unknown, a: unknown) => void
const host = document.createElement('aside')
const acoes = { selecionar: vi.fn(), isolarComunidade: vi.fn(), abrirMetodo: vi.fn(), abrirSpec: vi.fn(), centralizar: vi.fn(), fixar: vi.fn(), mostrarNoMapa: vi.fn() }
const ganchos = {
  desenhar: vi.fn(), escolher: vi.fn(() => null), enquadrar: vi.fn(), giro: () => 0, abaAberta: vi.fn(() => true),
  aoMontar: vi.fn(), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}
const no = (id: string) => M.G!.byId.get(id)!
const mostra = (id: string | null) => render(id ? no(id) : null, acoes)

beforeAll(async () => {
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, host)
  M = await import('../src/graph/motor')
  C = await import('../src/graph/config')
  I = await import('../src/panels/ilhas')
  M.registrarMotor(ganchos); M.registrarUniverso(ganchos)
  M.gBuild(); M.gApply(0)
  render = I.ilhaDoNo(host) as typeof render
})

describe('painel do nó', () => {
  it('sem seleção: as dicas de uso do mapa', () => {
    mostra(null)
    expect(host.querySelector('h3')!.textContent).toBe('Detalhe')
    expect(host.querySelectorAll('ul.hints li').length).toBe(4)
  })
  it('selos, grau e PageRank; a comunidade leva o nome do doc mais central', () => {
    mostra('Alfa_dev/CLAUDE.md')
    const n = no('Alfa_dev/CLAUDE.md')
    expect(host.querySelector('.gp-head h3')!.textContent).toBe(n.lab)
    expect(host.querySelector('.slug')!.textContent).toBe('Alfa_dev/CLAUDE.md')
    const selos = [...host.querySelectorAll('.stline .badge')].map(b => b.textContent)
    expect(selos).toContain('área ' + n.area)
    expect(selos).toContain('comunidade ' + n.lab)   // é o top[0] da comunidade 1
    expect(selos).not.toContain('ponte')             // pc 0,444
    const fatos = [...host.querySelectorAll('.facts > div')].map(d => d.lastChild!.textContent)
    expect(fatos.slice(0, 2)).toEqual([String(n.grau_in), String(n.grau_out)])
    expect(fatos[2]).toMatch(new RegExp(' · #' + M.G!.prRank.get(n.id) + ' de 37$'))
  })
  it('ações: centralizar, fixar, comunidade e fechar chamam o mapa', () => {
    const n = no('Alfa_dev/CLAUDE.md')
    const btn = (t: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === t)!
    btn('Centralizar').click(); expect(acoes.centralizar).toHaveBeenCalledWith(n)
    btn('Fixar posição').click(); expect(acoes.fixar).toHaveBeenCalledWith(n)
    host.querySelector<HTMLButtonElement>('.stline button.badge')!.click(); expect(acoes.isolarComunidade).toHaveBeenCalledWith(1)
    host.querySelector<HTMLButtonElement>('[aria-label="Fechar detalhe"]')!.click(); expect(acoes.selecionar).toHaveBeenCalledWith(null)
  })
  it('vizinhos: citado por e aponta para, do maior PageRank; clicar seleciona centralizando', () => {
    const n = no('Alfa_dev/CLAUDE.md')
    const secs = [...host.querySelectorAll('.gp-sec')].map(s => s.textContent)
    expect(secs).toEqual(['Citado por (' + M.G!.ins[n.i].length + ')', 'Aponta para (' + M.G!.outs[n.i].length + ')'])
    const outs = [...host.querySelectorAll('ul.nlist')].at(-1)!
    const prs = [...outs.querySelectorAll('button')].map(b => no(b.title).pagerank)
    expect(prs).toEqual([...prs].sort((a, b) => b - a))
    outs.querySelector<HTMLButtonElement>('button')!.click()
    expect(acoes.selecionar).toHaveBeenLastCalledWith(outs.querySelector('button')!.title, true)
  })
  it('fixado: o botão vira "Soltar posição" (aria-pressed)', async () => {
    const F = await import('../src/graph/fixados')
    F.PIN.set('Alfa_dev/CLAUDE.md', [0, 0]); mostra('Alfa_dev/CLAUDE.md')
    const b = [...host.querySelectorAll<HTMLButtonElement>('button')].find(x => x.textContent === 'Soltar posição')!
    expect(b.getAttribute('aria-pressed')).toBe('true')
    F.PIN.clear()
  })
  it('nó fora do recorte: aviso e "Mostrar no mapa"; sem "Centralizar"', () => {
    C.GF.q = 'zzzz-nada'; M.gApply(0)
    mostra('Alfa_dev/CLAUDE.md')
    expect(host.querySelector('.gp-out')!.textContent).toContain('Fora do recorte atual do mapa.')
    expect([...host.querySelectorAll('button')].some(b => b.textContent === 'Centralizar')).toBe(false)
    host.querySelector<HTMLButtonElement>('.gp-out button')!.click()
    expect(acoes.mostrarNoMapa).toHaveBeenCalledWith(no('Alfa_dev/CLAUDE.md'))
    C.GF.q = ''; M.gApply(0)
  })
  it('ponte (coeficiente ≥ 0,6 e 8+ ligações) ganha o selo, que abre o Método', () => {
    const n = no('Alfa_dev/CLAUDE.md'), antes = [n.pc, n.deg]
    n.pc = 0.72; n.deg = 8
    try {
      mostra(n.id)
      const b = [...host.querySelectorAll<HTMLButtonElement>('.stline button')].find(x => x.textContent === 'ponte')!
      expect(b.title).toContain('Coeficiente de participação 0,72')
      b.click(); expect(acoes.abrirMetodo).toHaveBeenCalledWith('pontes', b)
    } finally { [n.pc, n.deg] = antes }
  })
})

describe('pacote de contexto', () => {
  it('copia o markdown do servidor e diz quantos docs e tokens; erro do servidor vira aviso', async () => {
    const P = await import('../src/lib/pacote')
    const texto = '# x\n## Mapa (12 docs, 5 com o texto)\n' + 'a'.repeat(390)
    const escreve = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: escreve } })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(texto))))
    const out = { textContent: '' as string | null }
    await P.copiarPacote('Alfa_dev/CLAUDE.md', 2, out)
    expect(escreve).toHaveBeenCalledWith(texto)
    expect(out.textContent).toBe('Copiado: 5 de 12 docs com o texto · ~' + Math.ceil(texto.length / 4) + ' tokens')
    expect(P.urlDoPacote('a.md', 2)).toBe('/context.md?id=a.md&saltos=2&tokens=' + P.tokensDoPacote() + '&citacoes=0')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('sem servidor', { status: 503 }))))
    await P.copiarPacote('a.md', 1, out)
    expect(out.textContent).toBe('Não deu para copiar: sem servidor')
    vi.unstubAllGlobals()
  })
})
