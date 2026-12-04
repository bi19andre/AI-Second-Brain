// @vitest-environment happy-dom
// Gaveta da spec e do Método em React (src/panels/Gaveta.tsx): fatos, raia, caixas marcadas × total com a base
// escolhida (fica até recarregar), ADRs e notas ligados, "Ver no grafo", indicador ao vivo, Esc e "Fechar" devolvendo
// o foco a quem abriu, redesenho no lugar com dados novos (manter) e slug que sumiu, sobre a fixture do contrato.
// Execução: cd web && npx vitest run test/gaveta.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
type Gaveta = typeof import('../src/panels/Gaveta')
let G: Gaveta
const tick = () => new Promise(r => setTimeout(r, 0))
const opener = document.createElement('button')
const dr = () => document.querySelector<HTMLElement>('aside.drawer')
const sem = { verNoGrafo: null, aoVivo: false }

beforeAll(async () => {
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, opener)
  G = await import('../src/panels/Gaveta')
})

describe('gaveta da spec', () => {
  it('abre como diálogo modal, trava a rolagem do painel e foca "Fechar"', () => {
    opener.focus()
    G.abrirSpec('login-social', opener, sem)
    expect(dr()!.getAttribute('role')).toBe('dialog')
    expect(dr()!.getAttribute('aria-modal')).toBe('true')
    expect(dr()!.querySelector('#dr-title')!.textContent).toBe('Login social')
    expect(document.documentElement.classList.contains('noscroll')).toBe(true)
    expect(document.activeElement!.classList.contains('close')).toBe(true)
    expect(G.specDaGaveta()).toBe('login-social')
    expect(document.body.lastElementChild!.contains(dr())).toBe(true)   // por cima de tudo
  })
  it('fatos, seções contadas, raia e a sequência de status', () => {
    const fatos = Object.fromEntries([...dr()!.querySelectorAll('.facts > div')].map(d => [d.firstChild!.textContent, d.lastChild!.textContent]))
    expect(fatos['Andamento']).toBe('~60% · _INDEX')
    expect(fatos['Critérios']).toBe('3 de 5 (seções de critérios/fases)')
    expect(fatos['Status declarado em']).toBe('frontmatter · "em-desenvolvimento"')
    expect(fatos['Última atividade']).toBe('28/11/2026 · nota')
    expect(dr()!.querySelector('.seq')!.textContent).toContain('"Critérios de aceite" (2/2)')
    expect(dr()!.querySelectorAll('#dr-lane svg rect').length).toBe(3)
    expect([...dr()!.querySelectorAll('#dr-lane .legend > span')].map(s => s.textContent)).toEqual(['Rascunho', 'Em desenvolvimento', 'Antes do histórico'])
    expect([...dr()!.querySelectorAll('.seq')][1].textContent).toMatch(/→ 15\/10 em desenvolvimento · hoje$/)
  })
  it('caixas × total: rótulos no fim e a base de contagem escolhida vale na próxima abertura', async () => {
    expect([...dr()!.querySelectorAll('#dr-burn text.endlabel')].map(t => t.textContent)).toEqual(['5 total', '3 feitos'])
    expect(dr()!.querySelector('#dr-burn .legend .dim')!.textContent).toBe('(todas as caixas do arquivo: fases, tarefas e critérios)')
    ;[...dr()!.querySelectorAll<HTMLButtonElement>('.seg button')].find(b => b.textContent === 'Só critérios de aceite/fases')!.click(); await tick()
    expect(dr()!.querySelector('#dr-burn .legend .dim')!.textContent).toBe('(só as seções de critérios de aceite/fases)')
    G.abrirSpec('login-social', opener, sem)
    expect(dr()!.querySelector('#dr-burn .legend .dim')!.textContent).toBe('(só as seções de critérios de aceite/fases)')
  })
  it('ADRs e notas ligados, com a via e o que não conta como atividade', () => {
    const [adrs, notas] = [...dr()!.querySelectorAll('ul.mini')]
    expect([...adrs.querySelectorAll('.via')].map(v => v.textContent)).toEqual([
      'cita a spec · aceito · (sem módulo) · cita 4 specs: não conta como atividade'.replace('4', String(fixture.ao_vivo.status.adrs[0].specs.length)),
      'citado pela spec · proposto · Authentication', 'cita a spec e é citado por ela · aceito · Login Social'])
    expect([...notas.querySelectorAll('.via')].map(v => v.textContent)).toEqual(['nota de sessão · no inbox', 'nota de sessão · consolidada',
      'nota de sessão · no inbox · marcador de pendências, não conta como atividade'])
  })
  it('Esc fecha e devolve o foco a quem abriu', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(dr()).toBeNull()
    expect(document.documentElement.classList.contains('noscroll')).toBe(false)
    expect(document.activeElement).toBe(opener)
    expect(G.specDaGaveta()).toBeNull()
  })
  it('"Fechar" e o fundo também devolvem o foco', () => {
    G.abrirSpec('pagamentos-2026-10', opener, sem)
    dr()!.querySelector<HTMLButtonElement>('.close')!.click()
    expect(dr()).toBeNull(); expect(document.activeElement).toBe(opener)
    G.abrirSpec('pagamentos-2026-10', opener, sem)
    document.querySelector<HTMLElement>('.scrim')!.click()
    expect(dr()).toBeNull(); expect(document.activeElement).toBe(opener)
  })
  it('"Ver no grafo" só com nó no grafo; ao vivo, o indicador vai no topo', () => {
    const ver = vi.fn()
    G.abrirSpec('relatorios-gerenciais', opener, { verNoGrafo: ver, aoVivo: true })
    ;[...dr()!.querySelectorAll<HTMLButtonElement>('.acts button')].find(b => b.textContent === 'Ver no grafo')!.click()
    expect(ver).toHaveBeenCalled()
    const ind = dr()!.querySelector('.drhead .live')!   // o indicador de panels/AoVivo.tsx (aqui, retrato)
    expect(ind.className).toBe('live off'); expect(ind.textContent).toContain('retrato de')
    expect(dr()!.querySelectorAll('.slug')[1].textContent).toBe('Renomeada — antes: relatorios-antigos (histórico e ligações somados)')
    G.fecharGaveta(true)
  })
  it('dados novos (manter): redesenha no lugar, sem mexer na rolagem nem no foco', () => {
    G.abrirSpec('login-social', opener, sem)
    const antes = dr()!, burn = antes.querySelector('#dr-burn')
    antes.scrollTop = 120
    const seg = antes.querySelector<HTMLButtonElement>('.seg button')!; seg.focus()
    G.abrirSpec('login-social', null, sem, true)
    expect(dr()).toBe(antes)
    expect(dr()!.querySelector('#dr-burn')).toBe(burn)
    expect(dr()!.scrollTop).toBe(120)
    expect(document.activeElement).toBe(seg)
  })
  it('spec que sumiu fecha a gaveta; arquivada mostra o arquivamento; sem caixas avisa', () => {
    G.abrirSpec('nao-existe', null, sem, true)
    expect(dr()).toBeNull()
    G.abrirSpec('busca-antiga', opener, sem)
    expect(dr()!.querySelector('.arch')!.textContent).toBe('Arquivada em: 20/11/2026Motivo: Entregue e documentada no módulo.Substituída por: 00_Context/modulos/Auth.md')
    expect(dr()!.querySelector('.stx')!.textContent).toBe('Status no corpo, antes do arquivamento: implementada')
    G.abrirSpec('ideia-solta', opener, sem)
    expect(dr()!.querySelector('#dr-burn .empty')!.textContent).toContain('não tem caixas de critério')
    G.fecharGaveta(true)
  })
})

describe('gaveta do Método', () => {
  it('números do vault, rola até a seção pedida e não conta como gaveta de spec', () => {
    const rola = vi.fn(); Element.prototype.scrollIntoView = rola
    G.abrirMetodo({ quando: '04/12 13:00', comunidades: 3, maiores: 'Auth (12), BI (9)', ponte: { nome: 'Índice', pc: 0.72, comunidades: 4 } }, 'pontes', opener)
    expect(dr()!.classList.contains('metodo')).toBe(true)
    expect(dr()!.getAttribute('aria-labelledby')).toBe('mt-title')
    expect([...dr()!.querySelectorAll('p.dado')].map(p => p.textContent)).toEqual([
      'Neste vault: 3 comunidades com 2 ou mais docs. As maiores: Auth (12), BI (9).',
      'Neste vault, a ponte mais forte: Índice (coeficiente 0,72, vizinhos em 4 comunidades).'])
    expect(rola).toHaveBeenCalledTimes(1)
    expect(G.specDaGaveta()).toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(dr()).toBeNull()
  })
})
