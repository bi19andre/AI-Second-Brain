// @vitest-environment happy-dom
// Aba Linha do tempo em React (src/panels/Linha.tsx, raias em src/panels/raias.ts e Raias.tsx, cores em
// src/ui/coresDeStatus.ts): trechos da raia, filtros (busca, status atual, arquivadas), tabela, dica do trecho, cores
// dos status na legenda, raias largas × celular e o clique na spec, sobre a fixture do contrato.
// Execução: cd web && npx vitest run test/linha.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Spec, Status } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const ST = fixture.ao_vivo.status as Status
type Ilhas = typeof import('../src/panels/ilhas')
type Raias = typeof import('../src/panels/raias')
let I: Ilhas, R: Raias
const tick = () => new Promise(r => setTimeout(r, 0))
const abrirSpec = vi.fn()
const spec = (slug: string) => ST.specs.find(s => s.slug === slug) as Spec
/** valor num campo controlado pelo React (o setter nativo, senão o React não vê a troca) */
function poe(el: HTMLInputElement | HTMLSelectElement, v: string, evento: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event(evento, { bubbles: true }))
}

beforeAll(async () => {
  localStorage.removeItem('vault-panel:cores-status')
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip)
  I = await import('../src/panels/ilhas')
  R = await import('../src/panels/raias')
})

describe('raias', () => {
  it('antes da 1ª versão no histórico = sem-historico; status repetido emenda; termina no dia seguinte a hoje', () => {
    const L = R.laneSegs(spec('login-social'))
    expect(L.ini).toBe('2026-09-20')
    expect(L.segs).toEqual([
      { a: '2026-09-20', b: '2026-10-01', st: 'sem-historico' },
      { a: '2026-10-01', b: '2026-10-15', st: 'rascunho' },
      { a: '2026-10-15', b: '2026-12-02', st: 'em-desenvolvimento' },
    ])
    expect(R.segSeq(L, spec('login-social'))).toMatch(/^20\/09 .+ → 01\/10 rascunho → 15\/10 em desenvolvimento · hoje$/)
  })
  it('arquivada para no arquivamento (histórico depois dele não conta)', () => {
    const s = spec('busca-antiga'), L = R.laneSegs(s)
    expect(L.endX).toBe('2026-11-21')
    expect(L.segs).toEqual([{ a: '2026-11-01', b: '2026-11-21', st: 'arquivada' }])
    expect(R.segSeq(L, s)).toBe('01/11 arquivada · arquivada em 20/11/2026')
  })
})

describe('aba Linha do tempo', () => {
  const host = document.createElement('div')
  const titulos = () => [...host.querySelectorAll('.tl-row .lbl button')].map(b => b.textContent)
  beforeAll(() => {
    document.body.appendChild(host)
    I.ilhaDeLinha(host)({ specs: ST.specs, historicoInicio: ST.resumo.historico_inicio, abrirSpec })
  })

  it('sem arquivadas por padrão, em ordem de criação; contagem e tabela do mesmo recorte', () => {
    expect(titulos()).toEqual(['Ideia solta', 'Login social', 'Relatórios', 'Pagamentos'])
    expect(host.querySelector('.count')!.textContent).toBe('4 specs')
    expect([...host.querySelectorAll('table.rows tbody tr')].map(tr => tr.children[1].textContent))
      .toEqual(['01/12/2025 ≈', '20/09/2026', '01/10/2026 ≈', '15/10/2026'])
    expect(host.querySelector('p.caption')!.textContent).toContain('(desde 01/10/2026)')
  })
  it('um retângulo por trecho; antes do histórico hachurado, "sem status" com contorno tracejado', () => {
    const rows = [...host.querySelectorAll('.tl-row')]
    expect(rows[1].querySelectorAll('rect').length).toBe(3)
    expect(rows[1].querySelector('svg')!.getAttribute('aria-label')).toContain('Rascunho desde 01/10/2026')
    const ideia = rows[0].querySelectorAll('rect')   // existia antes do histórico (hachurado), depois sem status
    expect(ideia[0].getAttribute('style')).toContain('url(#hatch)')
    expect(ideia[1].getAttribute('style')).toContain('stroke-dasharray: 3 2')
  })
  it('a dica do trecho mostra o status e o período', () => {
    const alvo = host.querySelectorAll('.tl-row')[1].querySelectorAll('rect')[1]
    for (const tipo of ['pointerover', 'pointerenter']) alvo.dispatchEvent(new PointerEvent(tipo, { bubbles: true, clientX: 10, clientY: 10 }))
    const tip = document.getElementById('tip')!
    expect(tip.hidden).toBe(false)
    expect(tip.textContent).toContain('Login social')
    expect(tip.textContent).toContain('de 01/10/2026 a 14/10/2026 · 14 dias')
  })
  it('"Incluir arquivadas" traz a arquivada com a marca do arquivamento', async () => {
    host.querySelector<HTMLInputElement>('label.chk input')!.click(); await tick()
    expect(titulos()).toContain('Busca antiga')
    expect(host.querySelector('.count')!.textContent).toBe('5 specs')
    expect(document.getElementById('tip')!.hidden).toBe(true)   // redesenho fecha a dica
  })
  it('filtro "Arquivadas" liga as arquivadas sozinho; busca; recorte vazio', async () => {
    host.querySelector<HTMLInputElement>('label.chk input')!.click(); await tick()
    poe(host.querySelector('select')!, 'arquivada', 'change'); await tick()
    expect(host.querySelector<HTMLInputElement>('label.chk input')!.checked).toBe(true)
    expect(titulos()).toEqual(['Busca antiga'])
    poe(host.querySelector('select')!, '', 'change'); await tick()
    const busca = host.querySelector<HTMLInputElement>('input[type=search]')!
    busca.value = 'pagam'; busca.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(r => setTimeout(r, 200))
    expect(titulos()).toEqual(['Pagamentos'])
    busca.value = 'zzz'; busca.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(r => setTimeout(r, 200))
    expect(host.querySelector('.tl p.empty')!.textContent).toBe('Nenhuma spec com esses filtros.')
    busca.value = ''; busca.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(r => setTimeout(r, 200))
  })
  it('"Ver como tabela" abre e fecha a tabela', async () => {
    const b = [...host.querySelectorAll<HTMLButtonElement>('.chart-head button')][0]
    const t = host.querySelector('table.rows')!.closest('[hidden], div')!.parentElement!
    expect(b.textContent).toBe('Ver como tabela')
    b.click(); await tick()
    expect(b.textContent).toBe('Ocultar tabela')
    expect(b.getAttribute('aria-expanded')).toBe('true')
    expect(t.hidden).toBe(false)
    b.click(); await tick()
    expect(t.hidden).toBe(true)
  })
  it('cor de status na legenda vale no painel inteiro, fica salva e "Cores padrão" desfaz', async () => {
    const cor = host.querySelector<HTMLInputElement>('input.lgcor[aria-label="Cor de Aprovada"]')!
    poe(cor, '#123456', 'input'); await tick()
    expect(document.documentElement.style.getPropertyValue('--st-aprovada')).toBe('#123456')
    expect(JSON.parse(localStorage.getItem('vault-panel:cores-status')!)).toEqual({ aprovada: '#123456' })
    const padrao = [...host.querySelectorAll<HTMLButtonElement>('.legend button')].find(b => b.textContent === 'Cores padrão')!
    padrao.click(); await tick()
    expect(document.documentElement.style.getPropertyValue('--st-aprovada')).toBe('')
    expect(localStorage.getItem('vault-panel:cores-status')).toBe('{}')
    expect([...host.querySelectorAll('.legend button')].some(b => b.textContent === 'Cores padrão')).toBe(false)
  })
  it('clicar no título abre a gaveta da spec', () => {
    host.querySelector<HTMLButtonElement>('.tl-row .lbl button')!.click()
    expect(abrirSpec).toHaveBeenCalledWith('ideia-solta', expect.any(HTMLElement))
  })
})

describe('largura', () => {
  it('estreita (< 640 px): título acima da raia, grade dentro de cada raia', () => {
    const host = document.createElement('div'); document.body.appendChild(host)
    I.ilhaDeLinha(host)({ specs: ST.specs, historicoInicio: null, abrirSpec })
    expect(host.querySelector('.tl-row')!.classList.contains('narrow')).toBe(true)
    expect(host.querySelector('.tl-over')).toBeNull()
    expect(host.querySelector('.tl-axis .flabel')).toBeNull()
  })
  it('larga: coluna de 260 px para o título e a linha de "hoje" sobre as raias', () => {
    const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')!
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return (this as HTMLElement).classList.contains('tl') ? 900 : 0 } })
    try {
      const host = document.createElement('div'); document.body.appendChild(host)
      I.ilhaDeLinha(host)({ specs: ST.specs, historicoInicio: null, abrirSpec })
      expect(host.querySelector<HTMLElement>('.tl-row')!.style.gridTemplateColumns).toBe('260px 634px')
      expect(host.querySelector('.tl-over.today')).not.toBeNull()
      expect(host.querySelector('.tl-axis .flabel')!.textContent).toBe('Spec')
    } finally { Object.defineProperty(HTMLElement.prototype, 'clientWidth', d) }
  })
})
