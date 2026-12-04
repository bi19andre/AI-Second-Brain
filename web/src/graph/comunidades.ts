// Nome de cada comunidade do grafo (Louvain): o rótulo do seu doc mais central; sem ele, "comunidade N".
import { GR } from '../data/grafo'
import { G } from './motor'

export function comNome(c: number): string {
  const M = GR && GR.metricas, x = M && M.comunidades ? M.comunidades.find(k => k.id === c) : null
  const n = x && x.top.length && G ? G.byId.get(x.top[0]) : null
  return n ? n.lab : 'comunidade ' + (c + 1)
}
