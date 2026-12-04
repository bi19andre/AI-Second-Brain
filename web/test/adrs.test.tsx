// @vitest-environment happy-dom
// Aba ADRs em React (src/panels/Adrs.tsx) com calor e linhas (src/panels/graficos/): recorte padrão de 90 dias,
// tabela, busca por número, cor por módulo, vistas barras/calor/linha (a escolha fica salva) e o acumulado.
// Execução: cd web && npx vitest run test/adrs.test.tsx
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Status } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8'))
const ST = fixture.ao_vivo.status as Status
type Ilhas = typeof import('../src/panels/ilhas')
let I: Ilhas
const tick = () => new Promise(r => setTimeout(r, 0))
const host = document.createElement('div')
const abrirSpec = vi.fn()

beforeAll(async () => {
  localStorage.removeItem('vault-panel:adrs-vista')
  const s = document.createElement('script')
  s.id = 'dados'; s.type = 'application/json'; s.textContent = JSON.stringify(fixture.ao_vivo)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true
  document.body.append(s, tip, host)
  I = await import('../src/panels/ilhas')
  I.ilhaDeAdrs(host)({ adrs: ST.adrs, abrirSpec })
})
const numeros = () => [...host.querySelectorAll('table.rows tbody tr')].map(tr => tr.children[1].textContent)
const botao = (t: string) => [...host.querySelectorAll<HTMLButtonElement>('.seg button')].find(b => b.textContent === t)!

describe('aba ADRs', () => {
  it('90 dias por padrão: tabela do recorte, mais recentes primeiro', () => {
    expect(numeros()).toEqual(['ADR-5', 'ADR-3', 'ADR-2'])
    expect(host.querySelector('.chart-head h2')!.textContent).toBe('ADRs por dia, por status')
    expect([...host.querySelectorAll('table.rows tbody tr')].map(tr => tr.children[3].textContent)).toEqual(['Aceito', 'Proposto', 'Substituídoarquivado'])
    expect(host.querySelector('table.rows tbody tr:nth-child(2) td.m')!.textContent).toBe('Authenticationauth')   // nome bruto ≠ canônico
  })
  it('"Tudo" traz os sem data na tabela; o rodapé conta os sem data e os aproximados', async () => {
    botao('Tudo').click(); await tick()
    expect(numeros()).toEqual(['ADR-5', 'ADR-3', 'ADR-2', 'ADR-1', 'ADR-4', '—'])
    expect(host.querySelector('p.caption')!.textContent).toContain('1 ADR(s) sem dia exato')
    expect(host.querySelector('p.caption')!.textContent).toContain('2 ADR(s) sem data ficam fora do gráfico')
  })
  it('busca por número e por módulo', async () => {
    const busca = host.querySelector<HTMLInputElement>('input[type=search]')!
    busca.value = 'adr-3'; busca.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(r => setTimeout(r, 200))
    expect(numeros()).toEqual(['ADR-3'])
    busca.value = ''; busca.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(r => setTimeout(r, 200))
    expect(numeros().length).toBe(6)
  })
  it('cor por módulo: legenda com os módulos e "Outros módulos" fora do top', async () => {
    botao('Módulo').click(); await tick()
    expect([...host.querySelectorAll('.legend > span')].map(s => s.firstChild!.nextSibling!.textContent)).toEqual(['Login Social', 'Authentication', 'Outros módulos'])
    botao('Status').click(); await tick()
  })
  it('calor: uma célula por dia do recorte, sem legenda de séries; a vista fica salva', async () => {
    botao('Calor por dia').click(); await tick()
    expect(localStorage.getItem('vault-panel:adrs-vista')).toBe('calor')
    expect(host.querySelector('.legend')).toBeNull()
    expect(host.querySelector('.chart svg')!.getAttribute('aria-label')).toMatch(/^ADRs por dia: mapa de calor com \d+ semanas/)
    expect(host.querySelectorAll('.chart svg rect').length).toBeGreaterThan(90)
  })
  it('linha: uma linha por série com dado; o acumulado só aparece aqui', async () => {
    const acum = host.querySelector<HTMLLabelElement>('label.chk')!
    expect(acum.hidden).toBe(true)
    botao('Linha').click(); await tick()
    expect(acum.hidden).toBe(false)
    expect(host.querySelectorAll('.chart svg path').length).toBe(3)   // aceito, substituído, proposto
    acum.querySelector('input')!.click(); await tick()
    expect(host.querySelector('.chart-head h2')!.textContent).toBe('ADRs por dia, por status (acumulado)')
  })
  it('spec citada abre a gaveta', () => {
    ;(host.querySelector('button.chip') as HTMLButtonElement).click()
    expect(abrirSpec).toHaveBeenCalledWith('busca-antiga', expect.any(HTMLElement))
  })
})
