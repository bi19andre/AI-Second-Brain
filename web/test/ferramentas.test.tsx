// @vitest-environment happy-dom
// Ferramentas sobre o mapa e barra de isolamento em React (src/panels/Ferramentas.tsx), tela cheia e lateral
// (src/ui/tela.ts) e as peças em DOM puro (src/panels/sobreOMapa.ts): botões e rótulos, recolher a lateral (salvo),
// tela cheia com Esc, reserva das configurações, texto do isolamento, saltos, copiar o recorte, dica e alvo de soltar.
// Execução: cd web && npx vitest run test/ferramentas.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
let M: typeof import('../src/graph/motor'), C: typeof import('../src/graph/config'), T: typeof import('../src/ui/tela')
let I: typeof import('../src/panels/ilhas')
const tools = document.createElement('div'), iso = document.createElement('div'), foco = document.createElement('div')
foco.id = 'foco'
const tick = () => new Promise(r => setTimeout(r, 0))
let aberta = true
const acoes = { configuracoes: vi.fn(() => { aberta = !aberta }), cfgAberta: () => aberta }
const ganchos = {
  desenhar: vi.fn(), escolher: vi.fn(() => null), enquadrar: vi.fn(), giro: () => 0, abaAberta: vi.fn(() => true),
  aoMontar: vi.fn(), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}
const btn = (rot: string) => tools.querySelector<HTMLButtonElement>('button[aria-label="' + rot + '"]')!

beforeAll(async () => {
  localStorage.clear()
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, foco, tools, iso)
  M = await import('../src/graph/motor'); C = await import('../src/graph/config'); T = await import('../src/ui/tela')
  I = await import('../src/panels/ilhas')
  M.registrarMotor(ganchos); M.registrarUniverso(ganchos); M.gBuild(); M.gApply(0)
  I.ilhaDasFerramentas(tools)(acoes)
})

describe('ferramentas do mapa', () => {
  it('botões na ordem, com nome acessível', () => {
    expect([...tools.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent)).toEqual(
      ['Recolher a coluna lateral', 'Aproximar', 'Afastar', 'Enquadrar', 'Reorganizar', 'Configurações', 'Tela cheia'])
    expect(btn('Configurações').getAttribute('aria-expanded')).toBe('true')
  })
  it('recolher a lateral: classe no #foco, salvo e o botão vira "Mostrar"', async () => {
    btn('Recolher a coluna lateral').click(); await tick()
    expect(T.TELA.recolhida).toBe(true)
    expect(foco.classList.contains('recolhida')).toBe(true)
    expect(localStorage.getItem('vault-panel:lateral-recolhida')).toBe('1')
    expect(btn('Mostrar a coluna lateral').getAttribute('aria-expanded')).toBe('false')
    btn('Mostrar a coluna lateral').click(); await tick()
    expect(foco.classList.contains('recolhida')).toBe(false)
  })
  it('tela cheia liga, o botão diz como sair, e Esc sai', async () => {
    btn('Tela cheia').click(); await tick()
    expect(document.documentElement.classList.contains('tela-cheia')).toBe(true)
    expect(btn('Sair da tela cheia (Esc)').getAttribute('aria-pressed')).toBe('true')
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick()
    expect(document.documentElement.classList.contains('tela-cheia')).toBe(false)
    expect(btn('Tela cheia').getAttribute('aria-pressed')).toBe('false')
  })
  it('reserva das configurações chama o legado', () => {
    btn('Configurações').click()
    expect(acoes.configuracoes).toHaveBeenCalled()
  })
})

describe('barra de isolamento', () => {
  it('quem está isolado e quantos relacionados; saltos mudam o recorte e ficam salvos', async () => {
    const n = M.G!.byId.get('Alfa_dev/CLAUDE.md')!, voltar = vi.fn()
    const render = I.ilhaDoIsolamento(iso)
    C.GF.isoProf = 1; render(n, false, voltar)
    const q = (await import('../src/graph/modelo')).gIsoSet(M.G!, n, 1).size - 1
    expect(iso.querySelector('span')!.textContent).toBe('Só ' + n.lab + ' e ' + q + (q === 1 ? ' relacionado' : ' relacionados'))
    expect(iso.querySelector<HTMLButtonElement>('.btn.primary')!.title).toBe('Volta ao mapa inteiro')
    iso.querySelector<HTMLButtonElement>('.btn.primary')!.click(); expect(voltar).toHaveBeenCalled()
    const area = document.createElement('div'), ferr = document.createElement('div'), barra = document.createElement('div')
    ferr.className = 'gtools'; ferr.innerHTML = '<button type="button">Aproximar</button>'; barra.className = 'giso'
    area.append(ferr, barra); document.body.append(area)
    ferr.firstElementChild!.getClientRects = () => [{}] as unknown as DOMRectList   // happy-dom não mede layout
    const r2 = I.ilhaDoIsolamento(barra); r2(n, false, () => { barra.hidden = true })   // como o legado: a barra some
    barra.querySelector<HTMLButtonElement>('.btn.primary')!.click()
    expect(document.activeElement).toBe(ferr.firstElementChild)   // o botão sumiu: foco na 1ª ferramenta
    expect(iso.querySelector('.fgroup')!.getAttribute('title')).toContain('Até quantos saltos')
    ;[...iso.querySelectorAll<HTMLButtonElement>('.seg button')].find(b => b.textContent === '2')!.click()
    expect(C.GF.isoProf).toBe(2)
    expect(localStorage.getItem('vault-panel:isolamento-saltos')).toBe('2')
    render(n, false, voltar)
    expect(iso.querySelector('span')!.textContent).toMatch(/ \(até 2 saltos\)$/)
    expect([...iso.querySelectorAll('button')].at(-1)!.hidden).toBe(true)   // copiar só ao vivo
  })
  it('ao vivo, copiar o recorte diz o resultado no botão e na dica', async () => {
    const n = M.G!.byId.get('Alfa_dev/CLAUDE.md')!
    M.ISO.push(n.id)
    I.ilhaDoIsolamento(iso)(n, true, () => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(() => Promise.resolve()) } })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('# x\n## Mapa (3 docs, 2 com o texto)\n'))))
    const b = [...iso.querySelectorAll<HTMLButtonElement>('button')].at(-1)!
    expect(b.hidden).toBe(false); expect(b.textContent).toBe('Copiar pacote')
    b.click(); await tick(); await tick(); await tick()
    expect(b.textContent).toBe('Copiado')
    expect(b.title).toMatch(/^Copiado: 2 de 3 docs com o texto/)
    vi.unstubAllGlobals(); M.ISO.length = 0
  })
})

describe('peças sobre o mapa', () => {
  it('dica acende e some sozinha', async () => {
    vi.useFakeTimers()
    const { criarDica } = await import('../src/panels/sobreOMapa')
    const d = criarDica(false)
    expect(d.el.textContent).toBe('Ctrl + rolagem (ou pinça) para dar zoom')
    d.mostrar(); expect(d.el.classList.contains('show')).toBe(true)
    vi.advanceTimersByTime(1500); expect(d.el.classList.contains('show')).toBe(false)
    vi.useRealTimers()
  })
  it('alvo de soltar: convite, arrastando e o ponteiro dentro', async () => {
    const { criarAlvo } = await import('../src/panels/sobreOMapa')
    const a = criarAlvo()
    a.el.getBoundingClientRect = () => ({ left: 10, right: 50, top: 10, bottom: 50 }) as DOMRect
    a.estado('on'); expect(a.el.className).toBe('gdrop on'); expect(a.el.textContent).toBe('Arraste o nó até aqui para isolá-lo')
    a.estado('ativo'); expect(a.el.classList.contains('ativo')).toBe(true)
    expect(a.sobre(new MouseEvent('pointermove', { clientX: 20, clientY: 20 }))).toBe(true); expect(a.el.classList.contains('alvo')).toBe(true)
    expect(a.sobre(new MouseEvent('pointermove', { clientX: 80, clientY: 20 }))).toBe(false); expect(a.el.classList.contains('alvo')).toBe(false)
    a.estado(''); expect(a.el.classList.contains('on')).toBe(false)
  })
})
