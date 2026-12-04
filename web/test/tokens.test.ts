// Tokens do design system da marca bi19 (scripts/tokens.ts): o src/styles/tokens.css é o gerado do
// design-system/tokens.json (troca o JSON, roda npm run tokens); toda var(--x) usada no front existe; e cor solta no
// panel.css só entra pela lista de EXCEÇÕES registradas (status das specs, céu e estrelas do mapa, Planta, Grafite).
// Execução: cd web && npx vitest run test/tokens.test.ts
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CSS_DS, JSON_DS, gerarTokensCss, type Tokens } from '../scripts/tokens.ts'

const SRC = join(import.meta.dirname, '..', 'src')
const arquivos = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? arquivos(p) : [p] })
const ler = (p: string) => readFileSync(p, 'utf8')
const PANEL = ler(join(SRC, 'styles', 'panel.css'))

/** cores fora do design system, cada uma com o motivo no panel.css */
const EXCECOES = new Set([
  // status das specs (8 etapas editáveis; o design system ainda não tem a classificação)
  '#d55181', '#3987e5', '#c98500', '#199e70', '#9085e9', '#e66767', '#7f8c8d', '#a3b1b2',
  // céu, estrelas e aparência Pontos do mapa (o desenho do mapa, como o mapa-base do geomarketing)
  '#010205', '#070b17', '#1c232c', '#8a96a3', '#ffe3b3', '#ffa23d', '#ff6446', '#cddcff', '#fff6ea', '#ff9466',
  // Planta: o passo acima do blue-gray-600; Grafite: o degradê pedido pelo usuário
  '#3b5269', '#232526', '#323435', '#414345',
])

describe('tokens do design system', () => {
  it('tokens.css é o gerado do tokens.json', () => {
    expect(ler(CSS_DS)).toBe(gerarTokensCss(JSON.parse(ler(JSON_DS)) as Tokens))
  })
  it('nomes do design system: papéis, escala de espaço, tipo e cores de dado', () => {
    const css = ler(CSS_DS)
    for (const n of ['--surface:', '--surface-raised:', '--surface-muted:', '--ink:', '--ink-muted:', '--line:', '--focus:',
      '--action:', '--accent-soft:', '--space-md:', '--radius-frame:', '--shadow-float:', '--font-sans:', '--type-body-size:',
      '--data-1:', '--data-other:', '--data-seq-5:']) expect(css).toContain(n)
  })
  it('toda var(--x) usada no front está definida (fora os prefixos montados no código e o --hdr-h, posto pelo JS)', () => {
    const defs = new Set<string>()
    for (const css of [ler(CSS_DS), PANEL]) for (const m of css.matchAll(/(--[\w-]+)\s*:/g)) defs.add(m[1])
    const faltando = new Set<string>()
    for (const f of arquivos(SRC).filter(f => /\.(css|tsx?)$/.test(f))) {
      for (const m of ler(f).matchAll(/var\((--[\w-]+)/g)) if (!defs.has(m[1]) && !/-$/.test(m[1]) && m[1] !== '--c' && m[1] !== '--hdr-h') faltando.add(m[1])
    }
    expect([...faltando]).toEqual([])
  })
  it('cor solta no panel.css só da lista de exceções', () => {
    const soltas = [...PANEL.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map(m => m[0].toLowerCase()).filter(c => !EXCECOES.has(c))
    expect(soltas).toEqual([])
    expect(PANEL.match(/rgba?\(\s*\d/g) || []).toEqual([])   // rgba só sobre --tex-rgb
  })
})
