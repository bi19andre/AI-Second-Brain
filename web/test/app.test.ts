// @vitest-environment happy-dom
// A página inteira (src/app/app.ts e src/app/abaGrafo.ts) sobre o index.html de verdade e a fixture do contrato:
// abas no menu (setas, endereço #aba, painel visível), cabeçalho e rodapé, gaveta da spec a partir da aba Specs,
// aba Grafo montando lateral, busca, legenda, mapa, configurações e painel do nó, seleção vinda de outra aba
// ("Ver no grafo") e o indicador ao vivo que sobe para cima do mapa.
// Execução: cd web && npx vitest run test/app.test.ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const html = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8')
const tick = () => new Promise(r => setTimeout(r, 0))
const tab = (id: string) => document.getElementById('tab-' + id)!
const painel = (id: string) => document.getElementById('p-' + id)!

beforeAll(async () => {
  // o canvas do happy-dom não desenha: um contexto que aceita tudo basta para o motor montar
  const ctx = new Proxy({}, { get: (_, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext
  document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type="application/json"'))
  const s = document.createElement('script'); s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  document.body.appendChild(s)
  history.replaceState(null, '', '#specs')
  const A = await import('../src/app/app')
  A.iniciarPagina()
})

describe('página', () => {
  it('abre na aba do endereço; menu com as 5 abas e só um painel à vista', () => {
    expect([...document.querySelectorAll('#tabs [role="tab"]')].map(b => b.id)).toEqual(['tab-grafo', 'tab-specs', 'tab-linha', 'tab-adrs', 'tab-notas'])
    expect(tab('specs').getAttribute('aria-selected')).toBe('true'); expect(tab('specs').tabIndex).toBe(0); expect(tab('grafo').tabIndex).toBe(-1)
    expect(painel('specs').hidden).toBe(false); expect(painel('grafo').hidden).toBe(true)
    expect(painel('specs').textContent!.length).toBeGreaterThan(0)
  })
  it('cabeçalho e rodapé desenhados; indicador ao vivo no cabeçalho', () => {
    expect(document.getElementById('lead')!.textContent).toMatch(/specs abertas/)
    expect(document.querySelector('#foot p')!.textContent).toMatch(/^Gerado em /)
    expect(document.getElementById('live')!.parentElement!.classList.contains('hrow')).toBe(true)
  })
  it('setas no menu trocam de aba, levam o foco e o endereço', async () => {
    tab('specs').focus()
    tab('specs').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await tick()
    expect(tab('linha').getAttribute('aria-selected')).toBe('true'); expect(document.activeElement).toBe(tab('linha'))
    expect(location.hash).toBe('#linha'); expect(painel('linha').hidden).toBe(false); expect(painel('specs').hidden).toBe(true)
    tab('linha').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await tick()
    expect(tab('specs').getAttribute('aria-selected')).toBe('true')
  })
  it('a aba Specs abre a gaveta da spec', async () => {
    const card = painel('specs').querySelector<HTMLElement>('button.fpick')
    expect(card).not.toBeNull()
    card!.click(); await tick()
    expect(document.querySelector('aside.drawer')).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await tick()
    expect(document.querySelector('aside.drawer')).toBeNull()
  })
  it('aba Grafo: lateral com título, busca e legenda; mapa com ferramentas, configurações e o indicador por cima', async () => {
    tab('grafo').click(); await tick()
    expect(location.hash).toBe('#grafo')
    expect(document.getElementById('panel')!.classList.contains('is-uni')).toBe(true)
    const foco = document.getElementById('foco')!
    expect(foco.querySelector('.marca__titulo')!.textContent).toBe('AI Second Brain')
    expect(foco.querySelector('.fbusca input[role="combobox"]')).not.toBeNull()
    expect(foco.querySelector('.fsub')!.textContent).toMatch(/estrelas? no mapa · .* liga/)
    expect([...foco.querySelectorAll('.lg section.lgsec')].length).toBe(3)
    const mapa = foco.querySelector('.fmap')!
    expect(mapa.querySelector('.gwrap canvas')).not.toBeNull()
    expect(mapa.querySelectorAll('.gtools button').length).toBe(7)
    expect(mapa.querySelector('#g-config section[aria-label="Forças"]')).not.toBeNull()
    expect(mapa.lastElementChild!.id).toBe('live')   // o indicador ao vivo sobre o mapa
  })
  it('engrenagem da lateral abre e fecha as configurações', async () => {
    const gear = document.querySelector<HTMLButtonElement>('.marca__botao')!, cfg = document.getElementById('g-config')!
    const antes = cfg.hidden
    gear.click(); await tick()
    expect(cfg.hidden).toBe(!antes); expect(gear.getAttribute('aria-expanded')).toBe(String(antes))
    gear.click(); await tick()
    expect(cfg.hidden).toBe(antes)
  })
  it('"Ver no grafo" na gaveta (aberta pelo cartão da spec) seleciona o nó e mostra o painel de detalhe', async () => {
    const { specGid } = await import('../src/data/grafo'), { G } = await import('../src/graph/motor'), { shortTitle } = await import('../src/lib/texto')
    tab('specs').click(); await tick()
    // um cartão do quadro cuja spec está no grafo
    const specs = fixture.ao_vivo.status.specs as { slug: string, titulo: string }[]
    const doCartao = (b: HTMLButtonElement) => specs.find(x => shortTitle(x.titulo) === b.querySelector('.ft')!.textContent)
    const cartao = [...painel('specs').querySelectorAll<HTMLButtonElement>('button.fpick')].find(b => { const x = doCartao(b); return x && G!.byId.has(specGid(x.slug)) })!
    const spec = doCartao(cartao)!
    cartao.click(); await tick()
    const ver = [...document.querySelectorAll<HTMLButtonElement>('aside.drawer .acts button')].find(b => b.textContent === 'Ver no grafo')!
    ver.click(); await tick()
    expect(document.querySelector('aside.drawer')).toBeNull()
    expect(tab('grafo').getAttribute('aria-selected')).toBe('true')
    const p = document.querySelector<HTMLElement>('aside.gpanel')!
    expect(p.hidden).toBe(false)
    expect(p.querySelector('.slug')!.textContent).toBe(specGid(spec.slug))
  })
  it('voltar a outra aba devolve o indicador ao cabeçalho', async () => {
    tab('adrs').click(); await tick()
    expect(document.getElementById('live')!.parentElement!.classList.contains('hrow')).toBe(true)
    expect(document.getElementById('panel')!.classList.contains('is-uni')).toBe(false)
  })
})
