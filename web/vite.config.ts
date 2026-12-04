// Build do painel: UM HTML só (JS, CSS, fonte e ícone embutidos) em ../server/secondbrain/static/panel.html, que vai para o git —
// quem usa a ferramenta roda só o Python. O Python injeta os dados no lugar de __DATA__.
// Execução: npm run build (nesta pasta)
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import react from '@vitejs/plugin-react'
import { hashDasFontes } from './fonte.ts'

const SAIDA = join(import.meta.dirname, '..', 'server', 'secondbrain', 'static')

// O singlefile não embute o ícone da aba (asset do <link>): vai em base64, como era no vault_status.py.
function iconeEmbutido(): Plugin {
  const SRC = './src/assets/bi19-icone.svg'
  return {
    name: 'icone-embutido',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const b64 = readFileSync(join(import.meta.dirname, SRC)).toString('base64')
        return html.replace(`href="${SRC}"`, `href="data:image/svg+xml;base64,${b64}"`)
      },
    },
  }
}

function carimbo(): Plugin {
  return {
    name: 'carimbo-das-fontes',
    apply: 'build',
    writeBundle() {
      const de = join(SAIDA, 'index.html')
      const para = join(SAIDA, 'panel.html')
      const html = readFileSync(de, 'utf8')
      const marca = `<!-- Gerado por web/ (npm run build). Não edite. fontes-sha256: ${hashDasFontes()} -->`
      writeFileSync(de, html.replace(/^<!DOCTYPE html>/i, (d) => `${d}\n${marca}`))
      renameSync(de, para)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), iconeEmbutido(), viteSingleFile(), carimbo()],
  build: { outDir: SAIDA, emptyOutDir: false },   // a pasta tem também o graph_report.html
})
