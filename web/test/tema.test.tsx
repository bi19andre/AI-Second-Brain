// @vitest-environment happy-dom
// Menu de tema em React (src/panels/Tema.tsx): abre com o foco no item marcado, troca tema (com a textura guardada
// de cada tema) e textura sem fechar, salva a escolha, avisa quem pinta pelo tema; setas, Home/End, Esc, Tab, clique
// fora e o botão fecham devolvendo (ou não) o foco ao botão.
// Execução: cd web && npx vitest run test/tema.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8')

const tick = () => new Promise(r => setTimeout(r, 0))
const aoMudar = vi.fn()
const raiz = document.documentElement
let btn: () => HTMLButtonElement, menu: HTMLElement

beforeAll(async () => {
  localStorage.clear()
  localStorage.setItem('vault-panel:textura:claro', 'linho')
  raiz.dataset.textura = 'liso'
  document.body.innerHTML = '<nav class="tabs tema"><button type="button" id="tema-btn"></button></nav>' +
    '<div id="tema-menu" class="tmenu" role="menu" aria-label="Tema" hidden></div><div id="tip" hidden></div>'
  const s = document.createElement('script'); s.id = 'dados'; s.type = 'application/json'
  s.textContent = JSON.stringify(JSON.parse(fixture).ao_vivo); document.body.appendChild(s)   // o boot lê os dados ao carregar
  menu = document.getElementById('tema-menu')!
  const T = await import('../src/panels/Tema')
  T.montarMenuDeTema(aoMudar)
  btn = () => document.getElementById('tema-btn') as HTMLButtonElement
})
const itens = () => [...menu.querySelectorAll<HTMLButtonElement>('button')]
const item = (k: string) => menu.querySelector<HTMLButtonElement>('[data-k="' + k + '"]')!
const tecla = (key: string, shiftKey = false) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }))

describe('menu de tema', () => {
  it('botão diz o tema e a textura atuais; menu fechado', () => {
    expect(btn().getAttribute('aria-label')).toBe('Tema: Noite · textura: Liso')
    expect(btn().getAttribute('aria-expanded')).toBe('false')
    expect(btn().textContent).toBe('Tema')
    expect(menu.hidden).toBe(true)
  })
  it('abre com o foco no tema marcado; 5 temas e 7 texturas', async () => {
    btn().click(); await tick()
    expect(menu.hidden).toBe(false)
    expect(btn().getAttribute('aria-expanded')).toBe('true')
    expect(itens().length).toBe(12)
    expect(document.activeElement).toBe(item('t:escuro'))
  })
  it('trocar o tema aplica a textura guardada dele, salva, avisa e não fecha', async () => {
    item('t:claro').click(); await tick()
    expect(raiz.dataset.tema).toBe('claro')
    expect(raiz.dataset.textura).toBe('linho')
    expect(localStorage.getItem('vault-panel:tema')).toBe('claro')
    expect(aoMudar).toHaveBeenCalledTimes(1)
    expect(item('t:claro').getAttribute('aria-checked')).toBe('true')
    expect(item('x:linho').getAttribute('aria-checked')).toBe('true')
    expect(menu.hidden).toBe(false)
    expect(btn().getAttribute('aria-label')).toBe('Tema: Papel · textura: Linho')
  })
  it('textura vale só para o tema atual; Noite volta sem dataset de tema', async () => {
    item('x:pontos').click(); await tick()
    expect(localStorage.getItem('vault-panel:textura:claro')).toBe('pontos')
    item('t:escuro').click(); await tick()
    expect(raiz.dataset.tema).toBeUndefined()
    expect(raiz.dataset.textura).toBe('liso')
  })
  it('setas e Home/End andam pelos itens, dos temas às texturas', async () => {
    item('t:grafite').focus(); tecla('ArrowDown')
    expect(document.activeElement).toBe(item('x:quadriculado'))
    tecla('End'); expect(document.activeElement).toBe(item('x:liso'))
    tecla('ArrowDown'); expect(document.activeElement).toBe(item('t:escuro'))
    tecla('ArrowUp'); tecla('Home'); expect(document.activeElement).toBe(item('t:escuro'))
  })
  it('Esc e Tab fecham e devolvem o foco ao botão', async () => {
    tecla('Escape'); await tick()
    expect(menu.hidden).toBe(true); expect(document.activeElement).toBe(btn())
    btn().click(); await tick(); tecla('Tab'); await tick()
    expect(menu.hidden).toBe(true); expect(document.activeElement).toBe(btn())
  })
  it('clique fora fecha sem roubar o foco; o botão alterna', async () => {
    btn().click(); await tick()
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await tick()
    expect(menu.hidden).toBe(true)
    btn().click(); await tick(); expect(menu.hidden).toBe(false)
    btn().click(); await tick(); expect(menu.hidden).toBe(true)
  })
})
