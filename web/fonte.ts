// Carimbo das fontes do front: o mesmo cálculo do server/tests/test_panel_html.py (Python), que barra um
// static/panel.html compilado de fontes que já mudaram. Mudou a regra aqui, mude lá.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const AQUI = import.meta.dirname
const FIXOS = ['index.html', 'vite.config.ts', 'fonte.ts', 'package-lock.json']

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const p = join(dir, nome)
    return statSync(p).isDirectory() ? arquivos(p) : [p]
  })
}

export function hashDasFontes(): string {
  const caminhos = [...FIXOS.map((f) => join(AQUI, f)), ...arquivos(join(AQUI, 'src'))]
  const rels = caminhos.map((p) => relative(AQUI, p).split(sep).join('/')).sort()
  const h = createHash('sha256')
  for (const rel of rels) {
    // CRLF → LF: o clone do Windows (autocrlf) dá o mesmo carimbo
    const bytes = readFileSync(join(AQUI, rel)).toString('latin1').replaceAll('\r\n', '\n')
    h.update(rel + '\0').update(Buffer.from(bytes, 'latin1')).update('\0')
  }
  return h.digest('hex')
}
