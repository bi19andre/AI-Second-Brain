// Tokens do design system da marca bi19 → CSS. Fonte: design-system/tokens.json, cópia do project/tokens.json do
// artefato https://claude.ai/artifact/2mkcquPsxetoeAPBuhZLbt (o design system manda; aqui não se edita valor).
// Saída: src/styles/tokens.css, com os MESMOS nomes do design system (--ink, --surface, --space-md, --data-1…).
// O painel abre no tema escuro (Noite): o :root leva os valores do tema escuro e os temas claros do painel (Papel e
// Névoa) trocam os que mudam com o tema. Execução: cd web && npm run tokens (o test/tokens.test.ts barra o CSS
// desatualizado).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type Valor = string | { light: string; dark: string }
interface Token { name: string; value: Valor; usage?: string }
interface Estilo { name: string; fontSize: string; lineHeight: number; fontWeight: number; letterSpacing?: string }
export interface Tokens {
  name: string
  version: number
  color: { tokens: Token[] }
  type: { families: Record<string, string>; groups: { styles: Estilo[] }[] }
  spacing: { tokens: Token[] }
  radius: { tokens: Token[] }
  shadow: { tokens: Token[] }
}

/** seletor dos temas claros do painel (o resto é escuro) */
export const CLAROS = 'html:is([data-tema="claro"],[data-tema="nevoa"])'

/** "{blue-gray}" → var(--blue-gray); valor puro fica como está */
const css = (v: string): string => v.replace(/^\{([\w-]+)\}$/, 'var(--$1)')

export function gerarTokensCss(t: Tokens): string {
  const escuro: string[] = [], claro: string[] = []
  const linha = (n: string, v: string) => `  --${n}:${v};`
  for (const k of [...t.color.tokens, ...t.shadow.tokens]) {
    if (typeof k.value === 'string') { escuro.push(linha(k.name, css(k.value))); continue }
    escuro.push(linha(k.name, css(k.value.dark)))
    if (k.value.light !== k.value.dark) claro.push(linha(k.name, css(k.value.light)))
  }
  for (const k of [...t.spacing.tokens, ...t.radius.tokens]) escuro.push(linha(k.name, css(k.value as string)))
  for (const [f, v] of Object.entries(t.type.families)) escuro.push(linha('font-' + f, v))
  for (const g of t.type.groups) for (const s of g.styles) {
    escuro.push(linha(`type-${s.name}-size`, s.fontSize), linha(`type-${s.name}-weight`, String(s.fontWeight)),
      linha(`type-${s.name}-line`, String(s.lineHeight)))
    if (s.letterSpacing) escuro.push(linha(`type-${s.name}-tracking`, s.letterSpacing))
  }
  return `/* GERADO por web/scripts/tokens.ts a partir de web/design-system/tokens.json (design system ${t.name}, versão ${t.version}).
   Não edite: troque o JSON pelo do design system e rode npm run tokens. */
:root{
${escuro.join('\n')}
}
${CLAROS}{
${claro.join('\n')}
}
`
}

export const AQUI = join(import.meta.dirname, '..')
export const JSON_DS = join(AQUI, 'design-system', 'tokens.json')
export const CSS_DS = join(AQUI, 'src', 'styles', 'tokens.css')

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  writeFileSync(CSS_DS, gerarTokensCss(JSON.parse(readFileSync(JSON_DS, 'utf8')) as Tokens))
  console.log('gravado ' + CSS_DS)
}
