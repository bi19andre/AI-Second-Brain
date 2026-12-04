// @vitest-environment happy-dom
// Cabeçalho, rodapé e indicador ao vivo em React (src/panels/Cabecalho.tsx, src/panels/AoVivo.tsx) e o passo da
// engrenagem (src/panels/engrenagem.ts): seletor de projeto (título da aba, escolha que fica até os dados chegarem),
// resumo, rodapé com e sem histórico, estados do indicador (retrato, ao vivo, falha, sem contato), "há X", o piscar
// e a animação que puxa e devolve o título, sobre a fixture do contrato.
// Execução: cd web && npx vitest run test/cabecalho.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
let C: typeof import('../src/panels/Cabecalho'), V: typeof import('../src/panels/AoVivo')
let redesenha: () => void
const tick = () => new Promise(r => setTimeout(r, 0))
const troca = vi.fn()

beforeAll(async () => {
  document.body.innerHTML = '<header class="top"><div class="hrow"><h1 class="ptitle"><span>Andamento do</span> <select id="proj"></select></h1>' +
    '<span id="live" class="live off" aria-live="off"></span></div><p class="lead" id="lead"></p></header><footer id="foot"></footer><div id="tip" hidden></div>'
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo); document.body.appendChild(s)
  C = await import('../src/panels/Cabecalho'); V = await import('../src/panels/AoVivo')
  redesenha = C.montarCabecalho(troca); redesenha()
  V.montarIndicadorAoVivo(document.getElementById('live')!)
})

describe('cabeçalho e rodapé', () => {
  it('título com o projeto e o nome da aba do navegador', async () => {
    const { D } = await import('../src/data/status')
    const sel = document.querySelector<HTMLSelectElement>('#proj')!
    expect(document.querySelector('h1.ptitle span')!.textContent).toBe('Andamento do')
    expect(sel.value).toBe(D.projeto)
    expect([...sel.options].map(o => o.value)).toEqual(D.projetos && D.projetos.length ? D.projetos : [D.projeto])
    await tick(); expect(document.title).toBe('Andamento do ' + D.projeto)
  })
  it('resumo das contagens e o rodapé com a geração e as fontes', async () => {
    const { D } = await import('../src/data/status')
    const lead = document.getElementById('lead')!.textContent!
    expect(lead).toMatch(new RegExp('^' + D.resumo.specs_abertas + ' specs abertas · '))
    expect(lead).toContain(' — gerado em ')
    const ps = [...document.querySelectorAll('#foot p')].map(p => p.textContent)
    expect(ps[0]).toMatch(/^Gerado em \d\d\/\d\d\/\d{4} às \d\d:\d\d \(.+\) em [\d,]+ s/)
    expect(ps.some(t => t!.startsWith('Fontes: ' + D.fontes.vault))).toBe(true)
    expect(ps.at(-1)).toContain('./vault-panel.sh open')
  })
  it('trocar o projeto avisa e a escolha fica até os dados chegarem', async () => {
    const sel = document.querySelector<HTMLSelectElement>('#proj')!
    expect(sel.disabled).toBe(false)   // servido (a fixture é do modo ao vivo) e com dois projetos
    const alvo = sel.options[1].value
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(sel, alvo)
    sel.dispatchEvent(new Event('change', { bubbles: true })); await tick()
    expect(troca).toHaveBeenCalledWith(alvo)
    expect(sel.value).toBe(alvo)
  })
})

describe('indicador ao vivo', () => {
  const base = { aoVivo: true, gerado: '2026-12-04T10:00:00-03:00', conexao: 'ao-vivo' as const, erro: null, contato: 0, agora: Date.parse('2026-12-04T10:00:30-03:00') }
  it('"há X" em segundos, minutos e horas', () => {
    const t0 = Date.parse('2026-12-04T10:00:00-03:00')
    expect(V.agoTxt('2026-12-04T10:00:00-03:00', t0 + 12_000)).toBe('há 12 s')
    expect(V.agoTxt('2026-12-04T10:00:00-03:00', t0 + 3 * 60_000)).toBe('há 3 min')
    expect(V.agoTxt('2026-12-04T10:00:00-03:00', t0 + 125 * 60_000)).toBe('há 2 h 5 min')
    expect(V.agoTxt('2026-12-04T10:00:00-03:00', t0 + 120 * 60_000)).toBe('há 2 h')
  })
  it('estados: atualizado, sem mudanças, falha, sem contato e retrato', () => {
    expect(V.estadoAoVivo(base).cls).toBe('on')
    expect(V.estadoAoVivo({ ...base, contato: base.agora - 4000 }).title).toMatch(/último contato há 4 s\.$/)
    const velho = V.estadoAoVivo({ ...base, agora: base.agora + 600_000 })
    expect(velho.cls).toBe('on')
    const falha = V.estadoAoVivo({ ...base, erro: 'git falhou' })
    expect(falha.cls).toBe('wait'); expect(falha.title).toMatch(/^A última reconstrução falhou \(git falhou\)/)
    expect(V.estadoAoVivo({ ...base, conexao: 'reconectando' }).title).toBe('Sem contato com o servidor local; tentando de novo. Para subir: ./vault-panel.sh start')
    const r = V.estadoAoVivo({ ...base, aoVivo: false })
    expect(r.cls).toBe('off'); expect(r.title).toMatch(/^Retrato \(arquivo estático\): os dados são de 04\/12\/2026 10:00\./)
  })
  it('no cabeçalho: classe e dica no próprio #live; piscar acende e apaga o fundo', async () => {
    const live = document.getElementById('live')!, espera = (ms: number) => new Promise(r => setTimeout(r, ms))
    expect(live.className).toBe('live off')
    expect(live.querySelector('.ld')).not.toBeNull()
    expect(live.textContent).toContain('retrato de')
    V.piscarAoVivo(); await espera(20)
    expect(live.className).toBe('live off flash')
    await espera(1450)
    expect(live.className).toBe('live off')
  })
})

describe('engrenagem', () => {
  it('puxa com ocupado, inverte na ponta, devolve quando acaba e para no zero', async () => {
    const { engProximo } = await import('../src/panels/engrenagem')
    let p = engProximo({ avanco: 0, sentido: 0 }, 100, false)
    expect(p).toEqual({ avanco: 0, sentido: 0 })              // parado sem ocupado
    p = engProximo(p, 600, true); expect(p).toEqual({ avanco: 0.5, sentido: 1 })
    p = engProximo(p, 600, true); expect(p).toEqual({ avanco: 1, sentido: -1 })   // sumiu tudo: volta
    p = engProximo({ avanco: 0.5, sentido: 1 }, 300, false); expect(p).toEqual({ avanco: 0.25, sentido: -1 })   // acabou no meio
    p = engProximo(p, 600, false); expect(p).toEqual({ avanco: 0, sentido: 0 })
    expect(engProximo({ avanco: 0.1, sentido: -1 }, 600, true)).toEqual({ avanco: 0, sentido: 1 })   // ocupado de novo: puxa outra vez
  })
})
