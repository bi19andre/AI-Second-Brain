// @vitest-environment happy-dom
// Caixa "Configurações" do mapa em React (src/panels/Configuracoes.tsx): seções, minimizar, vista (Camadas e
// Círculos só na vista deles, separação fora das camadas), réguas da Tela salvas, "Soltar fixados", grade de cores
// dos círculos (cor, olho do fundo, Padrão) e as Forças com o Padrão, sobre o universo da fixture montado no motor.
// Execução: cd web && npx vitest run test/configuracoes.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
let C: typeof import('../src/graph/config'), F: typeof import('../src/graph/fixados'), M: typeof import('../src/graph/motor')
let render: (a: unknown) => void
const host = document.createElement('div')
const tick = () => new Promise(r => setTimeout(r, 0))
const acoes = {
  minimizar: vi.fn(), soltarFixados: vi.fn(), vista: vi.fn((v: string) => { C.GF.vista = v as typeof C.GF.vista }),
  filtros: { mostrarProjeto: vi.fn(), mostrarTodos: vi.fn(), trocarCor: vi.fn(), coresPadrao: vi.fn(), corPor: vi.fn(), isolarComunidade: vi.fn(),
    revelar: vi.fn(), abrirMetodo: vi.fn(), filtro: vi.fn() },
}
const ganchos = {
  desenhar: vi.fn(), escolher: vi.fn(() => null), enquadrar: vi.fn(), giro: () => 0, abaAberta: vi.fn(() => true),
  aoMontar: vi.fn(), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}
const secao = (t: string) => host.querySelector<HTMLElement>('section.gfsec[aria-label="' + t + '"]')!
const regua = (t: string) => host.querySelector<HTMLInputElement>('input[type="range"][aria-label="' + t + '"]')!
function poe(el: HTMLInputElement, v: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeAll(async () => {
  localStorage.clear()
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, host)
  M = await import('../src/graph/motor'); C = await import('../src/graph/config'); F = await import('../src/graph/fixados')
  const I = await import('../src/panels/ilhas')
  M.registrarMotor(ganchos); M.registrarUniverso(ganchos); M.gBuild(); M.gApply(0)
  C.GF.vista = 'livre'
  render = I.ilhaDasConfiguracoes(host) as typeof render
  render(acoes)
})

describe('configurações do mapa', () => {
  it('seções na ordem; Camadas e Círculos fora da vista livre; minimizar chama a página', () => {
    expect([...host.querySelectorAll('section.gfsec')].map(s => s.getAttribute('aria-label'))).toEqual(['Filtros', 'Tela', 'Camadas', 'Círculos', 'Forças'])
    expect(secao('Camadas').hidden).toBe(true); expect(secao('Círculos').hidden).toBe(true)
    host.querySelector<HTMLButtonElement>('.gfhead [aria-label="Minimizar as configurações"]')!.click()
    expect(acoes.minimizar).toHaveBeenCalled()
  })
  it('vista Camadas mostra a seção dela e tira a separação dos projetos; Projetos mostra Círculos', async () => {
    const vista = (l: string) => [...secao('Tela').querySelectorAll<HTMLButtonElement>('.seg button')].find(b => b.textContent === l)!
    vista('Camadas').click(); await tick()
    expect(acoes.vista).toHaveBeenLastCalledWith('camadas')
    expect(secao('Camadas').hidden).toBe(false)
    expect(regua('Separação dos projetos').closest('label')!.hidden).toBe(true)
    expect(vista('Camadas').getAttribute('aria-pressed')).toBe('true')
    vista('Projetos').click(); await tick()
    expect(secao('Camadas').hidden).toBe(true); expect(secao('Círculos').hidden).toBe(false)
    expect(regua('Separação dos projetos').closest('label')!.hidden).toBe(false)
  })
  it('régua da Tela muda o valor, escreve o número e salva', async () => {
    poe(regua('Tamanho dos nós'), '1.5'); await tick()
    expect(C.GF.tam).toBe(1.5)
    expect(localStorage.getItem('vault-panel:tamanho-nos')).toBe('1.5')
    expect(regua('Tamanho dos nós').closest('label')!.querySelector('output')!.textContent).toBe('1,50')
    expect(regua('Tamanho dos nós').getAttribute('aria-valuetext')).toBe('1,50')
  })
  it('"Soltar fixados" só com nó fixado, com a contagem', () => {
    const b = () => secao('Tela').querySelector<HTMLButtonElement>('.tlpin')!
    expect(b().hidden).toBe(true)
    F.PIN.set(M.G!.nodes[0].id, [0, 0]); render(acoes)
    expect(b().hidden).toBe(false)
    expect(b().textContent).toBe('Soltar 1 nó fixado')
    acoes.soltarFixados.mockImplementationOnce(() => { F.PIN.clear(); render(acoes) })   // como a página: redesenha na hora
    b().focus(); b().click(); expect(acoes.soltarFixados).toHaveBeenCalled()
    expect(b().hidden).toBe(true)
    expect(document.activeElement).toBe(regua('Movimento'))   // o botão sumiu: foco na régua de cima
  })
  it('círculos: uma linha por projeto no mapa; cor e olho do fundo valem e o Padrão limpa', async () => {
    const grade = secao('Círculos').querySelector<HTMLElement>('.camcores')!
    const ps = new Set(M.gVN.map(n => n.projeto).filter(Boolean))
    expect(ps.size).toBeGreaterThan(0); expect(grade.querySelectorAll(".nm").length).toBe(ps.size)
    const borda = grade.querySelector<HTMLInputElement>('input.lgcor')!
    expect(borda.classList.contains('auto')).toBe(true)
    poe(borda, '#123456'); await tick()
    expect(Object.values(C.CIR_COR.anel)).toContain('#123456')
    expect(grade.querySelector('input.lgcor')!.classList.contains('auto')).toBe(false)
    grade.querySelector<HTMLButtonElement>('.lgeye')!.click(); await tick()
    expect(Object.values(C.CIR_COR.off)).toContain(true)
    expect(grade.querySelector('.lgeye')!.getAttribute('aria-pressed')).toBe('false')
    secao('Círculos').querySelector<HTMLButtonElement>('.gfreset')!.click(); await tick()
    expect(Object.keys(C.CIR_COR.anel)).toEqual([]); expect(Object.keys(C.CIR_COR.off)).toEqual([])
    expect(grade.querySelector('input.lgcor')!.classList.contains('auto')).toBe(true)
  })
  it('forças: régua salva na chave da física e o Padrão volta aos valores do Obsidian', async () => {
    poe(regua('Força central'), '0.5'); await tick()
    expect(C.GF.cent).toBe(0.5)
    expect(localStorage.getItem(C.FIS_K.cent)).toBe('0.5')
    secao('Forças').querySelector<HTMLButtonElement>('.gfreset')!.click(); await tick()
    expect(C.GF.cent).toBe(C.FIS_PADRAO.cent)
    expect(regua('Força central').value).toBe(String(C.FIS_PADRAO.cent))
    expect(localStorage.getItem(C.FIS_K.cent)).toBe(String(C.FIS_PADRAO.cent))
  })
})
