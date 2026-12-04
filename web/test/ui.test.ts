// @vitest-environment happy-dom
// Utilitários de DOM do painel (src/ui/): h, ícones, status, controles e tooltip.
// Execução: cd web && npm test
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { h, sv } from '../src/ui/dom'
import { ico } from '../src/ui/icons'
import { badge, stm, swatch } from '../src/ui/status'
import { searchEl, seg, selectEl } from '../src/ui/controls'

describe('h e sv', () => {
  it('texto entra como texto, nunca como HTML', () => {
    const el = h('p', null, '<b>x</b>', 3, null, false, ['a', h('i')])
    expect(el.innerHTML).toBe('&lt;b&gt;x&lt;/b&gt;3a<i></i>')
  })
  it('atributos: class, booleano, nulo, evento', () => {
    const f = vi.fn()
    const el = h('button', { class: 'c', 'aria-busy': true, title: null, hidden: false, onclick: f, 'data-n': 0 })
    expect(el.className).toBe('c')
    expect(el.getAttribute('aria-busy')).toBe('')
    expect(el.hasAttribute('title')).toBe(false)
    expect(el.hasAttribute('hidden')).toBe(false)
    expect(el.getAttribute('data-n')).toBe('0')
    el.click()
    expect(f).toHaveBeenCalledOnce()
  })
  it('sv cria no namespace SVG', () => {
    expect(sv('circle', { r: 3, cx: null }).namespaceURI).toBe('http://www.w3.org/2000/svg')
  })
})

describe('ícones', () => {
  it('decorativo fica escondido do leitor de tela; com rótulo vira imagem', () => {
    expect(ico('focus').getAttribute('aria-hidden')).toBe('true')
    const c = ico('focus', 'Foco')
    expect([c.getAttribute('role'), c.getAttribute('aria-label')]).toEqual(['img', 'Foco'])
    expect(c.childNodes.length).toBeGreaterThan(0)
  })
  it('nome desconhecido dá svg vazio, sem erro', () => {
    expect(ico('nao-existe').childNodes.length).toBe(0)
  })
})

describe('status', () => {
  it('status desconhecido cai em "Sem status"', () => {
    expect(stm('xyz').l).toBe('Sem status')
  })
  it('amostra: cor por token, contorno e hachura', () => {
    expect(swatch('aprovada').getAttribute('style')).toBe('background:var(--st-aprovada)')
    expect(swatch('desconhecido').className).toBe('dot outline')
    expect(swatch('sem-historico', 'sw').className).toBe('sw hatch')
  })
  it('selo com o rótulo', () => {
    expect(badge('implementada').textContent).toBe('Implementada')
  })
})

describe('controles', () => {
  it('seg marca o escolhido e avisa', () => {
    const f = vi.fn()
    const g = seg('Ver', [{ v: 'a', l: 'A' }, { v: 'b', l: 'B' }], 'a', f)
    const [a, b] = g.querySelectorAll('button')
    expect(a.getAttribute('aria-pressed')).toBe('true')
    b.click()
    expect([a.getAttribute('aria-pressed'), b.getAttribute('aria-pressed')]).toEqual(['false', 'true'])
    expect(f).toHaveBeenCalledWith('b')
  })
  it('select vem no valor atual e avisa a troca', () => {
    const f = vi.fn()
    const s = selectEl('Projeto', [{ v: 'x', l: 'X' }, { v: 'y', l: 'Y' }], 'y', f)
    expect(s.value).toBe('y')
    s.value = 'x'; s.dispatchEvent(new Event('change'))
    expect(f).toHaveBeenCalledWith('x')
  })
  it('busca espera parar de digitar', () => {
    vi.useFakeTimers()
    const f = vi.fn()
    const i = searchEl('Buscar', '', f)
    i.value = 'ab'; i.dispatchEvent(new Event('input'))
    expect(f).not.toHaveBeenCalled()
    vi.advanceTimersByTime(140)
    expect(f).toHaveBeenCalledWith('ab')
    vi.useRealTimers()
  })
})

describe('tooltip', () => {
  let t: typeof import('../src/ui/tooltip'), tip: HTMLElement
  beforeAll(async () => {
    tip = document.body.appendChild(h('div', { id: 'tip', hidden: true }))
    t = await import('../src/ui/tooltip')   // o módulo pega o #tip ao carregar
  })
  it('mostra título, linhas e total; sabe de quem é', () => {
    const dono = document.body.appendChild(h('span'))
    t.showTip({ currentTarget: dono, clientX: 10, clientY: 10 }, 'Título', [{ l: 'specs', v: 1200, c: 'red' }, { l: 'só rótulo' }], 5)
    expect(tip.hidden).toBe(false)
    expect(tip.textContent).toBe('Título1.200specssó rótuloTotal: 5')
    expect(t.tipEDe(dono)).toBe(true)
    expect(t.tipEDe(null)).toBe(false)
  })
  it('esconder chama o off uma vez e solta o dono', () => {
    const off = vi.fn(), dono = h('span')
    t.showTip({ currentTarget: dono, clientX: 0, clientY: 0 }, null, [], null, off)
    t.hideTip(); t.hideTip()
    expect(off).toHaveBeenCalledOnce()
    expect(t.tipEDe(dono)).toBe(false)
  })
  it('no toque, sair do elemento não fecha', () => {
    t.showTip({ currentTarget: h('span'), clientX: 0, clientY: 0, pointerType: 'touch' }, 'x', [])
    t.leaveTip({ pointerType: 'touch' })
    expect(tip.hidden).toBe(false)
    t.leaveTip({ pointerType: 'mouse' })
    expect(tip.hidden).toBe(true)
  })
  it('tocar fora fecha', () => {
    const dono = document.body.appendChild(h('span'))
    t.showTip({ currentTarget: dono, clientX: 0, clientY: 0 }, 'x', [])
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(tip.hidden).toBe(true)
  })
})
