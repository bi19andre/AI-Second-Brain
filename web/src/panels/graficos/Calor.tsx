// Mapa de calor por dia (semanas em colunas, segunda a domingo nas linhas): intensidade = quantos itens no dia, rampa
// em raiz quadrada (o dia de pico não apaga os outros); a dica mostra a divisão pela cor escolhida.
import { useLayoutEffect, type ReactNode } from 'react'
import { HOJE } from '../../data/status'
import { MESES, br, ds, pd, segunda } from '../../lib/datas'
import { plural } from '../../lib/texto'
import { hideTip, leaveTip, moveTip, showTip } from '../../ui/tooltip'
import type { Serie } from './periodos'

export function Calor<T extends { data?: string | null }>({ largura: W, items, series, keyOf, ini, hoje = HOJE }:
  { largura: number; items: T[]; series: Serie[]; keyOf: (it: T) => string; ini: string; hoje?: string }) {
  useLayoutEffect(() => { hideTip() }, [items, series])
  const byDay = new Map<string, { t: number; v: Record<string, number> }>()
  items.forEach(a => {
    let c = byDay.get(a.data!); if (!c) { c = { t: 0, v: {} }; byDay.set(a.data!, c) }
    c.t++; const k = keyOf(a); c.v[k] = (c.v[k] || 0) + 1
  })
  let max = 1; byDay.forEach(c => { if (c.t > max) max = c.t })
  const DAY = 86400000, d0 = pd(segunda(ini)), d1 = pd(hoje), nW = Math.floor((d1.getTime() - d0.getTime()) / (7 * DAY)) + 1
  /* célula estica na largura do cartão (poucas semanas = blocos largos); a altura fica entre 12 e 28 px */
  const m = { t: 18, l: 32, r: 8 }, gap = 3
  const cw = Math.max(4, (W - m.l - m.r) / nW - gap), cs = Math.max(12, Math.min(28, cw)), gridH = 7 * (cs + gap), H = m.t + gridH + 34
  const bin = (v: number) => Math.min(5, 1 + Math.floor(Math.sqrt(v / max) * 4.999))
  const txt = (key: string, x: number, y: number, t: string, anchor: 'start' | 'end' = 'start') =>
    <text key={key} className="tick" x={x} y={y} dy="0.32em" textAnchor={anchor}>{t}</text>
  const nos: ReactNode[] = []
  ;['seg', '', 'qua', '', 'sex', '', ''].forEach((l, r) => { if (l) nos.push(txt('d' + r, m.l - 6, m.t + r * (cs + gap) + cs / 2, l, 'end')) })
  let mes = -1
  for (let d = d0; d <= d1; d = new Date(d.getTime() + DAY)) {
    const key = ds(d), col = Math.floor((d.getTime() - d0.getTime()) / (7 * DAY)), row = (d.getUTCDay() + 6) % 7
    const x = m.l + col * (cw + gap), y = m.t + row * (cs + gap)
    if (row === 0 && d.getUTCMonth() !== mes) { mes = d.getUTCMonth(); nos.push(txt('m' + key, x, m.t - 9, MESES[mes])) }
    if (key < ini) continue
    const c = byDay.get(key), v = c ? c.t : 0
    nos.push(<rect key={key} x={x} y={y} width={cw} height={cs} rx={2} style={{ fill: v ? 'var(--heat-' + bin(v) + ')' : 'var(--surface-muted)' }}
      onPointerEnter={ev => {
        const rows = c ? series.filter(se => c.v[se.k]).map(se => ({ c: se.c, v: c.v[se.k], l: se.l })).reverse() : []
        showTip(ev.nativeEvent, br(key) + (key === hoje ? ' (hoje)' : ''), rows.length ? rows : [{ l: 'nenhum ADR' }], rows.length > 1 ? v : null)
      }}
      onPointerMove={ev => moveTip(ev.nativeEvent)} onPointerLeave={ev => leaveTip(ev.nativeEvent)} />)
  }
  const ly = m.t + gridH + 12
  let lx = m.l
  nos.push(txt('menos', lx, ly + 5, 'menos')); lx += 40
  for (let i = 0; i <= 5; i++) { nos.push(<rect key={'esc' + i} x={lx} y={ly} width={10} height={10} rx={2} style={{ fill: i ? 'var(--heat-' + i + ')' : 'var(--surface-muted)' }} />); lx += 13 }
  nos.push(txt('mais', lx + 4, ly + 5, 'mais (pico: ' + plural(max, 'ADR', 'ADRs') + ' num dia)'))
  return <svg width={W} height={H} role="img" aria-label={'ADRs por dia: mapa de calor com ' + nW + ' semanas; "Ver como tabela" traz os números'}>{nos}</svg>
}
