// @vitest-environment happy-dom
// Aba Anotações em React (src/panels/Notas.tsx) e as barras por período (src/panels/graficos/): recorte, baldes,
// filtros, tabela do recorte, pendências fora do gráfico, "Ver como tabela" e o clique na spec, sobre a fixture do
// contrato montada numa ilha como o legado faz.
// Execução: cd web && npx vitest run test/notas.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Nota, Status } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const ST = fixture.ao_vivo.status as Status
type Periodos = typeof import('../src/panels/graficos/periodos')
type Ilhas = typeof import('../src/panels/ilhas')
let P: Periodos, I: Ilhas

beforeAll(async () => {
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  document.body.appendChild(s)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.appendChild(tip)   // o tooltip pega o #tip ao carregar
  P = await import('../src/panels/graficos/periodos')
  I = await import('../src/panels/ilhas')
})

describe('períodos', () => {
  const it3 = [{ data: '2026-11-30' }, { data: '2026-11-24' }, { data: null }, { data: '2026-12-09' }]
  it('recorte: sem data e depois de hoje ficam fora; por semana recua até a segunda', () => {
    expect(P.recorte(it3, '30', 'dia', '2026-12-01')).toEqual({ ini: '2026-11-02', inRange: [it3[0], it3[1]] })
    expect(P.recorte(it3, 'tudo', 'dia', '2026-12-01').ini).toBe('2026-11-24')
    expect(P.recorte(it3, 'tudo', 'semana', '2026-12-01').ini).toBe('2026-11-23')   // segunda-feira
  })
  it('baldes: um por dia até hoje, contagem por série, último em curso', () => {
    const B = P.baldes(P.recorte(it3, 'tudo', 'semana', '2026-12-01'), 'semana', () => 'x', '2026-12-01')
    expect(B.buckets.map(b => [b.key, b.total, b.emCurso])).toEqual([['2026-11-23', 1, false], ['2026-11-30', 1, true]])
    expect(P.tituloDoBalde(B.buckets[1], 'semana')).toBe('Semana de 30/11 a 06/12/2026 (em curso)')
    expect(P.periodoTxt('90', 'semana', '2026-09-07')).toBe('nos últimos 90 dias, em semanas inteiras (desde 07/09/2026)')
  })
})

describe('aba Anotações', () => {
  const host = document.createElement('div')
  const abrirSpec = vi.fn()
  let render: (p: { notas: Nota[]; abrirSpec: typeof abrirSpec }) => void
  beforeAll(() => {
    document.body.appendChild(host)
    render = I.ilhaDeNotas(host)
    render({ notas: ST.notas, abrirSpec })
  })
  const tick = () => new Promise(r => setTimeout(r, 0))   // o React aplica o clique no fim do evento
  const linhas = () => [...host.querySelectorAll('table.rows tbody tr')].map(tr => tr.children[1].textContent!.trim())

  it('tabela do recorte sem as pendências, mais recentes primeiro', () => {
    expect(linhas()).toEqual(['Sessão do login', 'Ideias', 'Sessão inicial'])
    expect(host.querySelector('.chart-head .sub')!.textContent).toMatch(/^3 notas desde o primeiro registro/)
  })
  it('gráfico de barras com legenda por tipo; pendências num cartão próprio', () => {
    expect(host.querySelectorAll('.chart svg path').length).toBe(3)
    expect([...host.querySelectorAll('.legend > span')].map(s => s.textContent)).toEqual(['Nota de sessão 2', 'Anotação 1'])
    const pend = [...host.querySelectorAll<HTMLElement>('.card')].at(-1)!
    expect(pend.hidden).toBe(false)
    expect(pend.querySelector('li')!.textContent).toContain('Pendências')
  })
  it('filtro de tipo e período recalculam o recorte', async () => {
    const sel = host.querySelector('select')!
    sel.value = 'anotacao'; sel.dispatchEvent(new Event('change', { bubbles: true })); await tick()
    expect(linhas()).toEqual(['Ideias'])
    sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); await tick()
    const b30 = [...host.querySelectorAll('.seg button')].find(b => b.textContent === '30 d') as HTMLButtonElement
    b30.click(); await tick()
    expect(b30.getAttribute('aria-pressed')).toBe('true')
    expect(linhas()).toEqual(['Sessão do login'])
  })
  it('"Ver como tabela" abre a tabela gêmea; spec abre a gaveta', async () => {
    const btn = host.querySelector('.chart-head button') as HTMLButtonElement
    const tbl = host.querySelector('table.data')!.parentElement!.parentElement!   // div.scroll-x → a div que esconde
    expect(tbl.hidden).toBe(true)
    btn.click(); await tick()
    expect([btn.textContent, btn.getAttribute('aria-expanded'), tbl.hidden]).toEqual(['Ocultar tabela', 'true', false])
    ;(host.querySelector('button.chip') as HTMLButtonElement).click()
    expect(abrirSpec).toHaveBeenCalledWith('login-social', expect.any(HTMLElement))
  })
  it('dados novos redesenham sem perder os filtros', () => {
    render({ notas: ST.notas.filter(n => n.titulo !== 'Sessão do login'), abrirSpec })
    expect(host.querySelector('.seg button[aria-pressed="true"]')!.textContent).toBe('30 d')
    expect(host.querySelector('table.rows')).toBeNull()
    expect(host.querySelector('p.empty')!.textContent).toBe('Nenhuma nota no período com esses filtros.')
  })
})

describe('barras: realce do período sob o ponteiro', () => {
  it('fica aceso enquanto o ponteiro anda sobre o período e apaga com a dica', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    I.ilhaDeNotas(host)({ notas: ST.notas, abrirSpec: () => {} })
    const alvo = [...host.querySelectorAll<SVGRectElement>('.chart svg > g:last-child rect')].at(-1)!
    const realce = host.querySelector<SVGRectElement>('.chart svg > rect')!
    const ev = (tipo: string) => alvo.dispatchEvent(new PointerEvent(tipo, { bubbles: true, clientX: 10, clientY: 10 }))
    ev('pointerover'); ev('pointerenter'); ev('pointermove'); ev('pointermove')
    await new Promise(r => setTimeout(r, 0))
    expect(realce.style.opacity).toBe('1')
    const T = await import('../src/ui/tooltip')
    T.hideTip()
    await new Promise(r => setTimeout(r, 0))
    expect(realce.style.opacity).toBe('0')
  })
})
