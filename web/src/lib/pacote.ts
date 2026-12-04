// Pacote de contexto (servidor ao vivo): o doc e os relacionados em markdown, até o limite de tokens escolhido
// (salvo neste navegador), para colar num agente.
import { GF } from '../graph/config'
import { nfmt } from './texto'
import { prefGet, prefSet } from './prefs'

let tokens = prefGet('vault-panel:pacote-tokens', 8000, 1000, 64000)
export function tokensDoPacote(): number { return tokens }
export function setTokensDoPacote(v: number): void { tokens = v; prefSet('vault-panel:pacote-tokens', v) }

export function urlDoPacote(id: string, saltos?: number): string {
  return '/context.md?' + new URLSearchParams({ id, saltos: String(saltos || 1), tokens: String(tokens), citacoes: GF.cit ? '1' : '0' })
}
/** monta e copia o pacote; out.textContent recebe o andamento e o resultado */
export async function copiarPacote(id: string, saltos: number, out: { textContent: string | null }): Promise<void> {
  out.textContent = 'Montando o pacote…'
  try {
    const r = await fetch(urlDoPacote(id, saltos))
    const t = await r.text()
    if (!r.ok) throw new Error(t.trim() || String(r.status))
    await navigator.clipboard.writeText(t)
    const m = /## Mapa \((\d+) docs, (\d+) com o texto/.exec(t)
    out.textContent = 'Copiado: ' + (m ? m[2] + ' de ' + m[1] + ' docs com o texto' : 'pacote') + ' · ~' + nfmt(Math.ceil(t.length / 4)) + ' tokens'
  } catch (e) { out.textContent = 'Não deu para copiar: ' + (e as Error).message }
}
