// Raia de status de uma spec: trechos da criação até hoje (ou até o arquivamento), um por status vigente; antes da
// 1ª versão no histórico o trecho é 'sem-historico'. Sem DOM.
import type { Spec } from '../contract/schema'
import { HOJE } from '../data/status'
import { addD, br, brc, ds, pd } from '../lib/datas'
import { stm } from '../ui/status'

export interface Trecho { a: string; b: string; st: string }
export interface Raia { ini: string; fim: string; endX: string; segs: Trecho[] }
type SpecDaRaia = Pick<Spec, 'criada_em' | 'arquivada' | 'arquivado_em' | 'status' | 'historico'>

export function laneSegs(s: SpecDaRaia, hoje: string = HOJE): Raia {
  const fim = s.arquivada && s.arquivado_em ? s.arquivado_em : hoje
  const pts = s.historico.filter(p => p.data <= fim)
  let ini = s.criada_em || (pts[0] ? pts[0].data : hoje)
  if (pts.length && pts[0].data < ini) ini = pts[0].data
  const endX = ds(addD(pd(fim), 1))
  const segs: Trecho[] = []
  if (!pts.length) { segs.push({ a: ini, b: endX, st: s.status }); return { ini, fim, endX, segs } }
  if (pts[0].data > ini) segs.push({ a: ini, b: pts[0].data, st: 'sem-historico' })
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i].data, b = i + 1 < pts.length ? pts[i + 1].data : endX, st = pts[i].status
    const last = segs[segs.length - 1]
    if (last && last.st === st) { last.b = b; continue }
    if (b > a) segs.push({ a, b, st })
  }
  return { ini, fim, endX, segs }
}

/** a sequência em texto ("01/10 rascunho → 15/10 aprovada · hoje") */
export function segSeq(L: Raia, s: Pick<Spec, 'arquivada' | 'arquivado_em'>): string {
  return L.segs.map(g => brc(g.a) + ' ' + stm(g.st).l.toLowerCase()).join(' → ') + (s.arquivada ? ' · arquivada em ' + br(s.arquivado_em) : ' · hoje')
}
