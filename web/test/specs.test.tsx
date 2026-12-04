// @vitest-environment happy-dom
// Página Specs em React (src/panels/Specs.tsx, andamento em src/panels/andamento.ts): kanban das etapas (contagem,
// fora do quadro, arquivadas em Finalizadas salvas, filtro, "Ver no grafo") e tabela de andamento (indicadores que
// filtram, grupos por status, medidor, parada, caixas no tempo, busca por palavras), a vista salva e os filtros que
// sobrevivem à troca de vista, sobre a fixture do contrato.
// Execução: cd web && npx vitest run test/specs.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Status } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const ST = fixture.ao_vivo.status as Status
type Ilhas = typeof import('../src/panels/ilhas')
let I: Ilhas
const tick = () => new Promise(r => setTimeout(r, 0))
const espera = () => new Promise(r => setTimeout(r, 200))
const abrirSpec = vi.fn(), verNoGrafo = vi.fn()
const host = document.createElement('div')
function poe(el: HTMLSelectElement, v: string) {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
function busca(v: string) {
  const i = host.querySelector<HTMLInputElement>('input[type=search]')!
  i.value = v; i.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeAll(async () => {
  localStorage.removeItem('vault-panel:specs-vista'); localStorage.removeItem('vault-panel:kanban-arquivadas')
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, host)
  I = await import('../src/panels/ilhas')
  I.ilhaDeSpecs(host)({ specs: ST.specs, regras: ST.regras, abrirSpec, verNoGrafo, foraDoGrafo: slug => slug === 'pagamentos-2026-10' })
})
const vista = (t: string) => [...host.querySelectorAll<HTMLButtonElement>('.vbar button')].find(b => b.textContent === t)!
const colunas = () => [...host.querySelectorAll('.sacol')].map(c => [c.getAttribute('aria-label'), [...c.querySelectorAll('.ft')].map(e => e.textContent)])

describe('kanban', () => {
  it('abre no kanban: três etapas, estudos e sem status fora do quadro (contados), arquivadas contadas à parte', () => {
    expect(vista('Kanban').getAttribute('aria-pressed')).toBe('true')
    expect(host.querySelector<HTMLElement>('#v-tabela')!.hidden).toBe(true)
    expect(colunas()).toEqual([['Não iniciadas', ['Pagamentos']], ['Em desenvolvimento', ['Login social']], ['Finalizadas', ['Relatórios']]])
    expect(host.querySelector('.count')!.textContent).toBe('1 não iniciada · 1 em desenvolvimento · 1 finalizada (+1 arquivadas) · fora do quadro: 1 sem status')
  })
  it('cartão: barra com ~ quando vem do _INDEX, dias sem atividade, alerta de parada', () => {
    const login = [...host.querySelectorAll('.fitem')].find(e => e.textContent!.includes('Login social'))!
    expect(login.querySelector('.fbar')!.getAttribute('aria-label')).toBe('60% de andamento')
    expect(login.querySelector('.fp')!.textContent).toBe('~60%')
    expect(login.querySelector('.fd')!.textContent).toBe('3 d')
    const pag = [...host.querySelectorAll('.fitem')].find(e => e.textContent!.includes('Pagamentos'))!
    expect(pag.querySelector('.fd')!.classList.contains('warn')).toBe(true)
    const rel = [...host.querySelectorAll('.fitem')].find(e => e.textContent!.includes('Relatórios'))!
    expect(rel.querySelector('.fmeta .dim')!.textContent).toBe('sem estimativa')
  })
  it('"Ver no grafo" desligado para spec fora do grafo; nos outros leva ao grafo; o título abre a gaveta', () => {
    const botoes = [...host.querySelectorAll<HTMLButtonElement>('.fmore')]
    expect(botoes[0].disabled).toBe(true)
    expect(botoes[0].title).toBe('Esta spec ainda não está no grafo')
    botoes[1].click()
    expect(verNoGrafo).toHaveBeenCalledWith('login-social')
    host.querySelector<HTMLButtonElement>('.fpick')!.click()
    expect(abrirSpec).toHaveBeenCalledWith('pagamentos-2026-10', expect.any(HTMLElement))
  })
  it('arquivadas em Finalizadas (a escolha fica salva) e filtro por nome', async () => {
    host.querySelector<HTMLInputElement>('#v-kanban label.chk input')!.click(); await tick()
    expect(localStorage.getItem('vault-panel:kanban-arquivadas')).toBe('1')
    expect(colunas()[2]).toEqual(['Finalizadas', ['Busca antiga', 'Relatórios']])   // mais recente primeiro
    busca('login'); await espera()
    expect(colunas().map(c => c[1])).toEqual([[], ['Login social'], []])
    expect(host.querySelector('.sacol .empty')!.textContent).toBe('Nada casa com o filtro.')
  })
})

describe('tabela', () => {
  const linhas = () => [...host.querySelectorAll('table.list tr.row .main button')].map(b => b.textContent)
  it('troca de vista salva; indicadores das abertas por status e o de paradas', async () => {
    vista('Tabela').click(); await tick()
    expect(localStorage.getItem('vault-panel:specs-vista')).toBe('tabela')
    expect(host.querySelector<HTMLElement>('#v-kanban')!.hidden).toBe(true)
    expect([...host.querySelectorAll('.kpi')].map(k => k.getAttribute('data-k') + '=' + k.querySelector('.val')!.textContent))
      .toEqual(['em-desenvolvimento=1', 'aprovada=1', 'rascunho=0', 'implementada=1', 'estudo-guia=0', 'desconhecido=1', 'parada=2'])
    expect(host.querySelector('details.method summary')!.textContent).toContain('sem atividade há mais de 30 dias')
  })
  it('grupos por status, sem arquivadas; medidor, critérios, parada e caixas no tempo', () => {
    expect([...host.querySelectorAll('tr.grp th')].map(t => t.textContent)).toEqual(['Em desenvolvimento · 1', 'Aprovadas · 1', 'Implementadas · 1', 'Sem status declarado · 1'])
    expect(host.querySelector('.count')!.textContent).toBe('4 specs')
    const [login, pag, rel, ideia] = [...host.querySelectorAll('tr.row')]
    expect(login.querySelector('.meter')!.getAttribute('aria-label')).toBe('cerca de 60% (_INDEX)')
    expect(login.querySelector('td[data-label="Critérios"]')!.textContent).toBe('3/5')
    expect(login.querySelector('td[data-label="Última atividade"] .src')!.textContent).toBe('nota ligada')
    expect(login.querySelector('svg.spark')!.getAttribute('aria-label')).toMatch(/^Caixas marcadas no arquivo: de 0% em \d\d\/\d\d\/\d{4} a 60% hoje$/)
    expect(pag.querySelector('.meter .pct')!.textContent).toBe('0%')
    expect(pag.querySelector('td[data-label="Andamento"] > div > .src')!.textContent).toBe('_INDEX: não iniciada')
    expect(pag.querySelector('td[data-label="Critérios"] .src')!.textContent).toBe('no arquivo')
    expect(rel.querySelector('td[data-label="Andamento"]')!.textContent).toBe('—no ar, caixas nunca marcadas')
    expect(rel.querySelector('td[data-label="Parada"] .dim')!.textContent).toBe('61 d')
    expect(ideia.querySelector('td[data-label="Parada"] .stale')!.textContent).toBe('365 d')
    expect(ideia.querySelector('td[data-label="Criada em"]')!.textContent).toBe('01/12/2025 ≈')
  })
  it('indicador filtra (de novo desfaz) e acompanha o seletor; "Arquivadas" liga as arquivadas', async () => {
    host.querySelector<HTMLButtonElement>('.kpi[data-k="parada"]')!.click(); await tick()
    expect(linhas()).toEqual(['Pagamentos', 'Ideia solta'])
    expect(host.querySelector<HTMLSelectElement>('#spec-st')!.value).toBe('parada')
    expect(host.querySelector('.kpi[data-k="parada"]')!.getAttribute('aria-pressed')).toBe('true')
    host.querySelector<HTMLButtonElement>('.kpi[data-k="parada"]')!.click(); await tick()
    expect(linhas().length).toBe(4)
    poe(host.querySelector('#spec-st')!, 'arquivada'); await tick()
    expect(host.querySelector<HTMLInputElement>('#v-tabela label.chk input')!.checked).toBe(true)
    expect(linhas()).toEqual(['Busca antiga'])
    expect(host.querySelector('tr.row .note')!.textContent).toBe('Arquivada em 20/11/2026')
    poe(host.querySelector('#spec-st')!, ''); await tick()
    host.querySelector<HTMLInputElement>('#v-tabela label.chk input')!.click(); await tick()
  })
  it('busca: todas as palavras, em slug, título, tag do _INDEX e status; recorte vazio', async () => {
    busca('google pronto'); await espera()
    expect(linhas()).toEqual(['Login social'])
    busca('microsoft escola'); await espera()
    expect(host.querySelector('.lst-wrap .empty')!.textContent).toBe('Nenhuma spec com esses filtros.')
  })
  it('voltar ao kanban mantém o filtro dele', async () => {
    vista('Kanban').click(); await tick()
    expect(host.querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('login')
    expect(colunas()[1]).toEqual(['Em desenvolvimento', ['Login social']])
  })
})
