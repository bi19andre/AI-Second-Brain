// O grafo na tela (/graph.json): a aba Grafo mostra o UNIVERSO (o vault inteiro); sem ele, o grafo do projeto.
// Binding vivo de ES, como em status.ts: GR, GR_EST e GR_MSG só mudam pelos setters.
import type { Grafo, GrafoEstado, Universo } from '../contract/schema'
import { BOOT } from './boot'
import { D } from './status'

export type GrafoDaTela = Grafo | Universo

export function grafoDaTela(g: Grafo | null | undefined): GrafoDaTela | null {
  return g && g.universo ? g.universo : (g || null)
}

export let GR: GrafoDaTela | null = null
/** versão e instância do /graph.json de cima, as que o aviso do SSE traz (o universo não tem as suas) */
export let GR_VERSAO: { versao?: number; instancia?: string } = {}
export let GR_EST: GrafoEstado
export let GR_MSG = ''

export function setGrafo(g: Grafo | null | undefined): void {
  GR = grafoDaTela(g)
  GR_VERSAO = g ? { versao: g.versao, instancia: g.instancia } : {}
}

/** troca o estado do recálculo; devolve se mudou */
export function setEstadoDoGrafo(est: GrafoEstado, msg?: string | null): boolean {
  if (est === GR_EST && (msg || '') === GR_MSG) return false
  GR_EST = est; GR_MSG = msg || ''
  return true
}

setGrafo(BOOT.grafo)
GR_EST = BOOT.grafo_estado || (GR ? 'pronto' : 'ausente')
GR_MSG = BOOT.grafo_msg || ''

const ehUniverso = (g: GrafoDaTela | null): g is Universo => !!g && 'universo' in g && g.universo === true

/** id do nó de uma spec do projeto aberto (no universo, com a pasta do projeto na frente) */
export function specGid(slug: string): string {
  return (ehUniverso(GR) ? (D.projeto || '') + '/' : '') + '01_Specs/' + slug + '.md'
}

/** slug da spec do projeto aberto que o nó é, ou null */
export function nodeSpecSlug(n: { id: string }): string | null {
  let id = n.id
  if (ehUniverso(GR)) { const pre = (D.projeto || '') + '/'; if (id.indexOf(pre) !== 0) return null; id = id.slice(pre.length) }
  return id.indexOf('01_Specs/') === 0 && id.split('/').length === 2 ? id.slice(9, -3) : null
}
