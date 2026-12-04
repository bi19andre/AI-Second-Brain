// @vitest-environment happy-dom
// Busca do mapa em React (src/panels/Busca.tsx): até 8 docs por PageRank que casam com todas as palavras (sem
// acento nem caixa), aviso sem resultado, setas que marcam e acendem o doc no mapa, Enter e clique que revelam,
// Esc e saída do campo que fecham, sobre o universo da fixture montado no motor.
// Execução: cd web && npx vitest run test/busca.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
let M: typeof import('../src/graph/motor')
const host = document.createElement('div')
const espera = (ms: number) => new Promise(r => setTimeout(r, ms))
const revelar = vi.fn()
const ganchos = {
  desenhar: vi.fn(), escolher: vi.fn(() => null), enquadrar: vi.fn(), giro: () => 0, abaAberta: vi.fn(() => true),
  aoMontar: vi.fn(), aoRecortar: vi.fn(), selecionar: vi.fn(), fixar: vi.fn(), dica: vi.fn(), alvoDeSoltar: vi.fn(),
  sobreOAlvo: vi.fn(() => false), isolar: vi.fn(),
}
const inp = () => host.querySelector<HTMLInputElement>('input[role="combobox"]')!
const lista = () => host.querySelector<HTMLElement>('#fres')!
const opcoes = () => [...lista().querySelectorAll<HTMLElement>('li[role="option"]')]
const tecla = (key: string) => inp().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
async function digita(v: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inp(), v)
  inp().dispatchEvent(new Event('input', { bubbles: true }))
  await espera(150)   // a busca espera 100 ms de pausa na digitação
}

beforeAll(async () => {
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, host)
  M = await import('../src/graph/motor')
  M.registrarMotor(ganchos); M.registrarUniverso(ganchos); M.gBuild(); M.gApply(0)
  const I = await import('../src/panels/ilhas')
  I.ilhaDaBusca(host)(revelar)
})

describe('busca do mapa', () => {
  it('fechada até digitar; casa todas as palavras, sem acento, do maior PageRank, até 8', async () => {
    expect(lista().hidden).toBe(true); expect(inp().getAttribute('aria-expanded')).toBe('false')
    await digita('CLAUDE')
    const esperado = M.G!.byPr.filter(n => n._hay.includes('claude')).slice(0, 8)
    expect(lista().hidden).toBe(false); expect(inp().getAttribute('aria-expanded')).toBe('true')
    expect(opcoes().map(li => li.querySelector('.t')!.getAttribute('title'))).toEqual(esperado.map(n => n.id))
    expect(opcoes()[0].querySelector('.sw')).not.toBeNull()
    await digita('alfa claude')
    expect(opcoes().map(li => li.querySelector('.t')!.getAttribute('title'))).toContain('Alfa_dev/CLAUDE.md')
    expect(opcoes().every(li => /alfa/i.test(li.querySelector('.t')!.getAttribute('title')!))).toBe(true)
  })
  it('sem resultado: avisa; campo vazio fecha', async () => {
    await digita('zzzz-nada')
    expect(lista().querySelector('li.vazio')!.textContent).toBe('Nenhum doc com esse nome')
    await digita('  ')
    expect(lista().hidden).toBe(true)
  })
  it('setas marcam (↑ de nenhum vai ao último) e acendem o doc; Enter revela o marcado', async () => {
    await digita('claude')
    const n = opcoes().length
    tecla('ArrowUp'); await espera(0)
    expect(opcoes()[n - 1].getAttribute('aria-selected')).toBe('true')
    tecla('ArrowDown'); await espera(0)
    expect(opcoes()[0].getAttribute('aria-selected')).toBe('true')
    expect(M.gHover!.id).toBe(opcoes()[0].querySelector('.t')!.getAttribute('title'))
    tecla('Enter'); await espera(0)
    expect(revelar).toHaveBeenLastCalledWith(M.G!.byId.get(opcoes()[0].querySelector('.t')!.getAttribute('title')!))
    expect(lista().hidden).toBe(true); expect(M.gHover).toBeNull()
  })
  it('Enter sem marcar revela o primeiro; clique revela; Esc fecha e apaga o destaque', async () => {
    await digita('claude')
    const primeiro = opcoes()[0].querySelector('.t')!.getAttribute('title')
    tecla('Enter'); expect(revelar).toHaveBeenLastCalledWith(M.G!.byId.get(primeiro!))
    await digita('claude ')
    const ultimo = opcoes().at(-1)!
    ultimo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(revelar).toHaveBeenLastCalledWith(M.G!.byId.get(ultimo.querySelector('.t')!.getAttribute('title')!))
    await digita('claude')
    tecla('ArrowDown'); await espera(0); expect(M.gHover).not.toBeNull()
    tecla('Escape'); await espera(0)
    expect(lista().hidden).toBe(true); expect(M.gHover).toBeNull()
  })
  it('sair do campo fecha a lista', async () => {
    await digita('claude')
    inp().focus(); inp().blur()
    await espera(150)
    expect(lista().hidden).toBe(true)
  })
})
