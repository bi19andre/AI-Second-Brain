// O status do projeto na tela (/data.json): o modelo e os índices derivados dele. Binding vivo de ES: quem importa
// D, ADR… sempre lê o valor atual; só setStatus() troca (no modo ao vivo, a cada versão nova).
import type { Adr, Nota, Spec, Status } from '../contract/schema'
import { BOOT } from './boot'

export interface Indices {
  ADR: Map<string, Adr>
  NOTA: Map<string, Nota>
  SPEC: Map<string, Spec>
  /** ADRs por módulo, sem o "(sem módulo)" */
  MOD_COUNT: Map<string, number>
  /** módulos do que tem mais ADR para o que tem menos */
  MOD_RANK: string[]
  /** os SERIES_DO_DS primeiros do MOD_RANK: cada um tem cor fixa nos gráficos */
  TOP_GERAL: string[]
}

/** séries com cor própria nos gráficos sem classificação: data-1 a data-6 do design system; o resto vai em "Outros" */
export const SERIES_DO_DS = 6

export function indexar(st: Status): Indices {
  const MOD_COUNT = new Map<string, number>()
  st.adrs.forEach(a => { if (a.modulo && a.modulo !== '(sem módulo)') MOD_COUNT.set(a.modulo, (MOD_COUNT.get(a.modulo) || 0) + 1) })
  const MOD_RANK = [...MOD_COUNT.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0])
  return {
    ADR: new Map(st.adrs.map(a => [a.id, a])),
    NOTA: new Map(st.notas.map(x => [x.id, x])),
    SPEC: new Map(st.specs.map(s => [s.slug, s])),
    MOD_COUNT, MOD_RANK, TOP_GERAL: MOD_RANK.slice(0, SERIES_DO_DS),
  }
}

export let D: Status
export let HOJE: string
export let ADR: Indices['ADR'], NOTA: Indices['NOTA'], SPEC: Indices['SPEC']
export let MOD_COUNT: Indices['MOD_COUNT'], MOD_RANK: string[], TOP_GERAL: string[]

export function setStatus(st: Status): void {
  D = st; HOJE = st.hoje;
  ({ ADR, NOTA, SPEC, MOD_COUNT, MOD_RANK, TOP_GERAL } = indexar(st))
}

setStatus(BOOT.status)
