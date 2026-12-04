// @vitest-environment happy-dom
// Legenda lateral e seção Filtros em React (src/panels/Legenda.tsx): seções que abrem e lembram, projetos com olho,
// contagem e cor, "Mostrar todos" e "Cores padrão", comunidades (cor por, ver só uma, "Mapa inteiro", método),
// pontes e os filtros de anexos, ADRs órfãos e citações, sobre o universo da fixture montado no motor.
// Execução: cd web && npx vitest run test/legenda.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
let M: typeof import('../src/graph/motor'), C: typeof import('../src/graph/config'), Cr: typeof import('../src/graph/cores')
let lateral: (a: unknown) => void, filtros: (a: unknown) => void
const hl = document.createElement('div'), hf = document.createElement('div')
hl.className = 'lg'   // como o contêiner da legenda na lateral
const tick = () => new Promise(r => setTimeout(r, 0))
const acoes = {
  mostrarProjeto: vi.fn(), mostrarTodos: vi.fn(), coresPadrao: vi.fn(), corPor: vi.fn(), isolarComunidade: vi.fn(), revelar: vi.fn(),
  abrirMetodo: vi.fn(), filtro: vi.fn(), trocarCor: vi.fn((p: string, c: string) => { Cr.PC[p] = c }),
}
const ganchos = {
  desenhar: vi.fn(), escolher: vi.fn(() => null), enquadrar: vi.fn(), giro: () => 0, abaAberta: vi.fn(() => true),
  aoMontar: vi.fn(), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}
const desenha = () => { lateral(acoes); filtros(acoes) }
const secao = (t: string) => hl.querySelector<HTMLElement>('section.lgsec[aria-label="' + t + '"]')!
function poe(el: HTMLInputElement, v: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeAll(async () => {
  localStorage.clear()
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, hl, hf)
  M = await import('../src/graph/motor'); C = await import('../src/graph/config'); Cr = await import('../src/graph/cores')
  const I = await import('../src/panels/ilhas')
  M.registrarMotor(ganchos); M.registrarUniverso(ganchos); M.gBuild(); M.gApply(0)
  lateral = I.ilhaDaLegenda(hl) as typeof lateral
  const { montarIlha } = await import('../src/panels/comum'), { FiltrosDoMapa } = await import('../src/panels/Legenda')
  const ilhaF = montarIlha(hf); filtros = a => ilhaF.render(<FiltrosDoMapa acoes={a as never} />)
  desenha()
})

describe('legenda lateral', () => {
  it('três seções fechadas; abrir mostra o corpo e a escolha sobrevive ao remontar', async () => {
    expect([...hl.querySelectorAll('section.lgsec')].map(s => s.getAttribute('aria-label'))).toEqual(['Projetos', 'Comunidades', 'Pontes'])
    const proj = secao('Projetos')
    expect(proj.querySelector<HTMLElement>('.lgcorpo')!.hidden).toBe(true)
    proj.querySelector<HTMLButtonElement>('.lgtoggle')!.click(); await tick()
    expect(secao('Projetos').classList.contains('aberta')).toBe(true)
    expect(secao('Projetos').querySelector('.lgtoggle')!.getAttribute('aria-expanded')).toBe('true')
    const I = await import('../src/panels/ilhas')
    const outro = document.createElement('div'); I.ilhaDaLegenda(outro)(acoes)
    expect(outro.querySelector('section.lgsec[aria-label="Projetos"]')!.classList.contains('aberta')).toBe(true)
  })
  it('projetos: um por linha com a contagem; olho, nome e número alternam; a cor não', () => {
    const lista = Cr.pjLista()
    expect(secao('Projetos').querySelector('.lgtoggle .cnt')!.textContent).toBe(lista.length + ' de ' + lista.length)
    const linhas = [...secao('Projetos').querySelectorAll<HTMLElement>('.lgrow')]
    expect(linhas.length).toBe(lista.length)
    const p = lista[0].p
    linhas[0].querySelector<HTMLButtonElement>('.lgeye')!.click()
    expect(acoes.mostrarProjeto).toHaveBeenLastCalledWith(p, false)
    linhas[0].querySelector<HTMLElement>('.lgn')!.click()
    expect(acoes.mostrarProjeto).toHaveBeenCalledTimes(2)
    linhas[0].querySelector<HTMLElement>('input.lgcor')!.click()
    expect(acoes.mostrarProjeto).toHaveBeenCalledTimes(2)
  })
  it('projeto oculto: linha apagada e "Mostrar todos"; cor trocada: "Cores padrão"', async () => {
    const p = Cr.pjLista()[0].p
    Cr.PJ_OFF.add(p); desenha()
    expect(secao('Projetos').querySelector('.lgrow')!.classList.contains('off')).toBe(true)
    acoes.mostrarTodos.mockImplementationOnce(() => { Cr.PJ_OFF.clear(); desenha() })   // como o mapa: redesenha na hora
    const todos = secao('Projetos').querySelector<HTMLButtonElement>('[data-f="p-todos"]')!
    todos.focus(); todos.click()
    expect(acoes.mostrarTodos).toHaveBeenCalled()
    expect(document.activeElement).toBe(secao('Projetos').querySelector('.lgeye'))   // o botão sumiu: foco no 1º olho
    poe(secao('Projetos').querySelector<HTMLInputElement>('input.lgcor')!, '#123456'); await tick()
    expect(acoes.trocarCor).toHaveBeenCalledWith(p, '#123456')
    expect(secao('Projetos').querySelector<HTMLInputElement>('input.lgcor')!.value).toBe('#123456')
    secao('Projetos').querySelector<HTMLButtonElement>('[data-f="c-padrao"]')!.click()
    expect(acoes.coresPadrao).toHaveBeenCalled()
    Cr.pcLimpar(); desenha()
    expect(secao('Projetos').querySelector('[data-f="c-padrao"]')).toBeNull()
  })
  it('comunidades: cor por, ver só uma, "Mapa inteiro" e o método', () => {
    const com = secao('Comunidades'), cs = fixture.ao_vivo.grafo.universo.metricas.comunidades
    expect(com.querySelectorAll('.lgcom').length).toBe(Math.min(12, cs.length))
    ;[...com.querySelectorAll<HTMLButtonElement>('.seg button')].find(b => b.textContent === 'Comunidade')!.click()
    expect(acoes.corPor).toHaveBeenCalledWith('comunidade')
    com.querySelector<HTMLButtonElement>('.lgcom')!.click()
    expect(acoes.isolarComunidade).toHaveBeenCalledWith(cs[0].id)
    C.GF.com = cs[0].id; desenha()
    expect(secao('Comunidades').querySelector('.lgcom')!.getAttribute('aria-pressed')).toBe('true')
    secao('Comunidades').querySelector<HTMLButtonElement>('[data-f="k-todas"]')!.click()
    expect(acoes.isolarComunidade).toHaveBeenLastCalledWith(cs[0].id)
    C.GF.com = null; desenha()
    const m = secao('Comunidades').querySelector<HTMLButtonElement>('[data-k="metodo-comunidades"]')!
    m.click(); expect(acoes.abrirMetodo).toHaveBeenCalledWith('comunidades', m)
  })
  it('pontes: clicar revela o doc no mapa', () => {
    const b = secao('Pontes').querySelector<HTMLButtonElement>('.lgcom')!
    b.click(); expect(acoes.revelar).toHaveBeenCalledWith(M.G!.byId.get(b.title))
  })
})

describe('filtros', () => {
  it('ADRs órfãos e citações com a contagem; o olho liga e desliga', () => {
    const linhas = [...hf.querySelectorAll<HTMLElement>('.gfsec .lgrow')]
    const nomes = linhas.map(l => l.querySelector('.lgn')!.textContent)
    expect(nomes).toContain('ADRs que ninguém cita')
    expect(nomes).toContain('Citações (ADR-NNN, caminhos em crase)')
    const cit = linhas.find(l => l.textContent!.startsWith('Citações'))!
    const n = M.G!.links.filter(l => !l.ex).length
    expect(cit.querySelector('b')!.textContent).toBe(String(n))
    cit.querySelector<HTMLButtonElement>('.lgeye')!.click()
    expect(acoes.filtro).toHaveBeenCalledWith('cit', !C.GF.cit)
  })
})
