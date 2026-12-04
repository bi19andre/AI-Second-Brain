// @vitest-environment happy-dom
// Universo 3D (src/graph/universo.ts) e cores dos projetos (src/graph/cores.ts): cores padrão pelo tamanho do projeto,
// escolha do usuário, cor por comunidade e de anexo, legibilidade no espaço, profundidade estável, nó sob o ponteiro
// e o registro do universo no motor. O desenho em si (canvas) se confere no navegador.
// Execução: cd web && npx vitest run test/universo.test.ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
type Motor = typeof import('../src/graph/motor')
type Universo = typeof import('../src/graph/universo')
type Cores = typeof import('../src/graph/cores')
type Config = typeof import('../src/graph/config')
let M: Motor, U: Universo, Cr: Cores, C: Config
const tela = {
  abaAberta: vi.fn(() => false), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}

beforeAll(async () => {
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  document.body.appendChild(s)
  M = await import('../src/graph/motor')
  U = await import('../src/graph/universo')      // registra-se no motor ao ser importado
  Cr = await import('../src/graph/cores')
  C = await import('../src/graph/config')
  M.registrarMotor(tela)
  M.gBuild()
  M.gApply(0)
})
beforeEach(() => { Cr.pcLimpar(); C.GF.cor = 'projeto'; delete document.documentElement.dataset.tema; U.temaMudou() })

describe('cores dos projetos', () => {
  it('padrão pelo tamanho do projeto (anexo quase não conta): paleta na ordem', () => {
    expect(Cr.pjLista()).toEqual([{ p: 'Alfa_dev', n: 29 }, { p: 'Beta_dev', n: 3 }, { p: 'memoria-agente', n: 2 }, { p: '(raiz)', n: 1 }])
    expect(Cr.pjLista().map(x => Cr.pcPadrao(x.p))).toEqual(Cr.PC_PALETA.slice(0, 4))
    expect(Cr.pcPadrao('nao-existe')).toBe(Cr.PC_NEUTRO)
  })
  it('a escolha do usuário vence o padrão; pcLimpar volta ao padrão sem trocar o objeto', () => {
    const pc = Cr.PC
    Cr.PC.Beta_dev = '#123456'
    expect(Cr.pjCor('Beta_dev')).toBe('#123456')
    Cr.pcLimpar()
    expect(Cr.PC).toBe(pc)
    expect(Cr.pjCor('Beta_dev')).toBe(Cr.PC_PALETA[1])
  })
  it('cor válida só #rrggbb; comunidade além das 8 maiores fica neutra', () => {
    expect([Cr.pcCor('#ABCDEF'), Cr.pcCor('red'), Cr.pcCor('#abc'), Cr.pcCor(null)]).toEqual(['#abcdef', null, null, null])
    expect([Cr.comCor(0), Cr.comCor(7), Cr.comCor(8), Cr.comCor(-1)]).toEqual([Cr.PC_PALETA[0], Cr.PC_PALETA[7], Cr.PC_NEUTRO, Cr.PC_NEUTRO])
    expect(Cr.pjNome('(raiz)')).toBe('raiz do vault')
  })
})

describe('cor de cada doc', () => {
  const no = (f: (n: import('../src/graph/modelo').NoG) => boolean) => M.G!.nodes.find(f)!
  it('universo: cor do projeto; anexo com cor própria só se escolhida', () => {
    const anexo = no(n => n.tipo === 'anexo'), doc = no(n => n.projeto === 'Beta_dev')
    expect(U.cosCorBase(doc)).toBe(Cr.PC_PALETA[1])
    expect(U.cosCorBase(anexo)).toBe(Cr.PC_PALETA[0])
    Cr.PC.__anexos = '#00ff00'
    expect(U.cosCorBase(anexo)).toBe('#00ff00')
  })
  it('cor por comunidade', () => {
    C.GF.cor = 'comunidade'
    const n = no(x => x.com != null)
    expect(U.cosCorBase(n)).toBe(Cr.comCor(n.com as number))
  })
  it('legível no espaço: cor escura clareia, clara fica; tema plano lê o data-tema', () => {
    expect(U.cosVis('#3987e5')).toBe('#3987e5')
    const escura = U.cosRgb(U.cosVis('#000033'))
    expect(escura.every(c => c > 0x33)).toBe(true)
    expect(U.cosTint('#000000', 1)).toBe('#ffffff')
    expect(U.cosRgb('lixo')).toEqual([200, 210, 255])
    expect(U.temaPlano()).toBe(false)
    document.documentElement.dataset.tema = 'claro'
    expect(U.temaPlano()).toBe(true)
  })
})

describe('profundidade e ponteiro', () => {
  it('profundidade estável por id, limitada e com balanço próprio', () => {
    U.cosDepth()
    const z = M.G!.nodes.map(n => n.z3!)
    expect(z.every(v => v >= -1.7 && v <= 1.7)).toBe(true)
    expect(new Set(z).size).toBeGreaterThan(1)
    U.cosDepth()
    expect(M.G!.nodes.map(n => n.z3)).toEqual(z)
    expect(M.G!.nodes.every(n => n.cw && n.cw.amp >= 2 && n.cw.amp <= 7)).toBe(true)
  })
  it('nó sob o ponteiro: o mais perto dentro do alvo (mínimo 7 px); fora de todos, nenhum', () => {
    const area = document.body.appendChild(document.createElement('div'))
    M.iniciarCanvas(area.appendChild(document.createElement('canvas')), area)
    M.gVN.forEach((n, k) => { n.px = 1000 + k * 50; n.py = 1000; n.pr = 2; n.sz = 0 })
    const [a, b] = M.gVN
    a.px = 100; a.py = 100; b.px = 108; b.py = 100
    const ev = (x: number, y: number) => new MouseEvent('pointermove', { clientX: x, clientY: y })
    expect(U.cosPick(ev(101, 100))).toBe(a)
    expect(U.cosPick(ev(107, 101))).toBe(b)
    expect(U.cosPick(ev(300, 300))).toBeNull()
  })
  it('aba do mapa: o universo pergunta ao motor, que pergunta à tela', () => {
    expect(M.abaDoMapaAberta()).toBe(false)
    tela.abaAberta.mockReturnValueOnce(true)
    expect(M.abaDoMapaAberta()).toBe(true)
  })
})
