// Barras por dia/semana (ADRs e anotações): recorte do período, baldes, títulos. Sem DOM.
import { HOJE } from '../../data/status'
import { addD, br, brc, ds, pd, segunda } from '../../lib/datas'

export type Grao = 'dia' | 'semana'
export interface Serie { k: string; l: string; c: string }
export interface Balde { key: string; values: Record<string, number>; total: number; emCurso: boolean }
export interface Recorte<T> { ini: string; inRange: T[] }
export interface Baldes<T> extends Recorte<T> { buckets: Balde[] }

/** recorte do período (30, 90 dias ou 'tudo'); por semana ele recua até a segunda-feira, para a 1ª barra ser uma
    semana inteira. Fica de fora o que não tem data ou tem data depois de hoje */
export function recorte<T extends { data?: string | null }>(items: T[], per: string, grao: Grao, hoje: string = HOJE): Recorte<T> {
  const dated = items.filter(i => i.data && i.data <= hoje)
  let ini = per === 'tudo' ? dated.reduce((m, i) => i.data! < m ? i.data! : m, hoje) : ds(addD(pd(hoje), -(+per - 1)))
  if (grao === 'semana') ini = segunda(ini)
  return { ini, inRange: dated.filter(i => i.data! >= ini) }
}

/** um balde por dia (ou semana) do início até hoje, com a contagem por série; o último sabe se está em curso */
export function baldes<T extends { data?: string | null }>(R: Recorte<T>, grao: Grao, keyOf: (it: T) => string, hoje: string = HOJE): Baldes<T> {
  const keys: string[] = []
  for (let d = pd(R.ini); d <= pd(hoje); d = addD(d, grao === 'dia' ? 1 : 7)) keys.push(ds(d))
  const map = new Map<string, Balde>(keys.map(k => [k, { key: k, values: {}, total: 0, emCurso: false }]))
  for (const it of R.inRange) {
    const b = map.get(grao === 'dia' ? it.data! : segunda(it.data!)); if (!b) continue
    const k = keyOf(it); b.values[k] = (b.values[k] || 0) + 1; b.total++
  }
  const buckets = [...map.values()]
  const last = buckets[buckets.length - 1]
  if (last) last.emCurso = grao === 'dia' ? last.key === hoje : ds(addD(pd(last.key), 6)) > hoje
  return { buckets, inRange: R.inRange, ini: R.ini }
}

export function tituloDoBalde(b: Balde, grao: Grao): string {
  if (grao === 'dia') return br(b.key) + (b.emCurso ? ' (hoje, em curso)' : '')
  return 'Semana de ' + brc(b.key) + ' a ' + br(ds(addD(pd(b.key), 6))) + (b.emCurso ? ' (em curso)' : '')
}

export function periodoTxt(per: string, grao: Grao, ini: string): string {
  if (per === 'tudo') return 'desde o primeiro registro'
  return 'nos últimos ' + per + ' dias' + (grao === 'semana' ? ', em semanas inteiras (desde ' + br(ini) + ')' : '')
}

/** total por série no recorte (a legenda mostra só as que aparecem) */
export function totaisPorSerie<T>(items: T[], keyOf: (it: T) => string): Record<string, number> {
  const t: Record<string, number> = {}
  for (const it of items) { const k = keyOf(it); t[k] = (t[k] || 0) + 1 }
  return t
}
