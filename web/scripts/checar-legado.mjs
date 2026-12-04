// O legado (src/legacy/panel.js) é JS: o build não acusa nome que sumiu nem atribuição a import, e os dois só
// quebram em tempo de execução (ReferenceError/TypeError), às vezes num clique raro. Enquanto o legado encolhe
// (etapa 4 do ADR-096), este script roda o tsc com checkJs e barra só esses erros.
// Execução: cd web && npm run check:legado   (também roda no typecheck e no build)
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const BARRA = {
  TS2304: 'nome não definido', TS2552: 'nome não definido', TS2588: 'atribuição a const', TS2630: 'atribuição a função',
  TS2632: 'atribuição a import', TS2539: 'atribuição a import', TS2540: 'atribuição a propriedade só de leitura',
}
const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url))   // o TS 7 não exporta bin/
const r = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.legado.json', '--pretty', 'false'], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) })
if (r.error || r.status === null) { console.error('não consegui rodar o tsc:', r.error || r.signal); process.exit(2) }
const erros = (r.stdout + r.stderr).split('\n').filter(l => /src\/legacy\//.test(l) && Object.keys(BARRA).some(c => l.includes(c)))
if (erros.length) {
  console.error('legado com erro que quebra em tempo de execução:\n' + erros.join('\n'))
  process.exit(1)
}
console.log('legado: nenhum nome solto nem atribuição a import')
