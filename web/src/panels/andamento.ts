// Andamento das specs sem DOM: ordem por % e a série das caixas marcadas ao longo do histórico.
import type { Spec } from '../contract/schema'

/** % de andamento para ordenar (sem medida = -1, vai para o fim) */
export function pctOf(s: Pick<Spec, 'andamento_pct'>): number { return s.andamento_pct == null ? -1 : s.andamento_pct }

export interface PontoDeCaixas { d: string; f: number; t: number }
/** caixas feitas/total em cada versão do histórico: 'arquivo' = todas as caixas · 'secoes' = só critérios de aceite/fases */
export function critSeries(s: Pick<Spec, 'historico'>, base?: string): PontoDeCaixas[] {
  const b = (base || 'arquivo') === 'secoes'
  return s.historico.map(p => ({ d: p.data, f: b ? p.crit_feitos : p.feitos, t: b ? p.crit_total : p.total }))
}
