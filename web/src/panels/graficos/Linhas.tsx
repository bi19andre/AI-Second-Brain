// Linhas por série sobre os mesmos períodos das barras; "Acumulado" soma desde o início do período. Dica com mira
// vertical: os valores daquele período, do maior para o menor.
import { useCallback, useLayoutEffect, useState, type PointerEvent } from 'react'
import { max } from 'd3-array'
import { scaleLinear, scalePoint } from 'd3-scale'
import { pointer } from 'd3-selection'
import { curveMonotoneX, line } from 'd3-shape'
import { brc } from '../../lib/datas'
import { nfmt } from '../../lib/texto'
import { hideTip, leaveTip, showTip } from '../../ui/tooltip'
import { tituloDoBalde, type Balde, type Grao, type Serie } from './periodos'

export function Linhas({ largura: W, buckets, series, grao, acum }:
  { largura: number; buckets: Balde[]; series: Serie[]; grao: Grao; acum: boolean }) {
  const [sel, setSel] = useState<number | null>(null)
  const sai = useCallback(() => setSel(null), [])   // estável: ver Barras
  useLayoutEffect(() => { hideTip(); setSel(null) }, [buckets, series, acum])
  const used = series.filter(se => buckets.some(b => b.values[se.k]))
  const val: Record<string, number[]> = {}
  used.forEach(se => { let c = 0; val[se.k] = buckets.map(b => { const v = b.values[se.k] || 0; c += v; return acum ? c : v }) })
  const H = 260, m = { t: 16, r: 14, b: 28, l: 40 }
  const x = scalePoint<string>().domain(buckets.map(b => b.key)).range([m.l, W - m.r]).padding(0.3)
  const X = (k: string) => x(k)!
  const maxV = max(used, se => max(val[se.k])) || 1
  const y = scaleLinear().domain([0, maxV]).nice().range([H - m.b, m.t])
  const yt = y.ticks(5).filter(Number.isInteger)
  const step = buckets.length > 1 ? X(buckets[1].key) - X(buckets[0].key) : (W - m.l - m.r)
  const every = Math.max(1, Math.ceil(44 / Math.max(1, step)))
  const traco = line<number>().x((_, i) => X(buckets[i].key)).y(v => y(v)).curve(curveMonotoneX)
  const mira = (ev: PointerEvent<SVGRectElement>) => {
    let i = Math.round((pointer(ev.nativeEvent, ev.currentTarget)[0] - X(buckets[0].key)) / step)
    i = Math.max(0, Math.min(buckets.length - 1, i))
    setSel(i)
    const rows = used.map(se => ({ c: se.c, v: val[se.k][i], l: se.l })).filter(r => r.v).sort((a, c) => c.v - a.v)
    showTip(ev.nativeEvent, tituloDoBalde(buckets[i], grao) + (acum ? ' — acumulado' : ''), rows.length ? rows : [{ l: 'nenhum' }], null, sai)
  }
  const cx = sel != null ? X(buckets[sel].key) : undefined
  return (
    <svg width={W} height={H} role="img" aria-label={'ADRs por ' + grao + (acum ? ', acumulado' : '') + ' em linhas; "Ver como tabela" traz os números'}>
      <g>{yt.map(t => <line key={t} x1={m.l} x2={W - m.r} y1={Math.round(y(t)) + .5} y2={Math.round(y(t)) + .5}
        style={{ stroke: t === 0 ? 'var(--line-strong)' : 'var(--line)', strokeWidth: 1 }} />)}</g>
      <g>{yt.map(t => <text key={t} className="tick" x={m.l - 7} y={y(t)} dy="0.32em" textAnchor="end">{nfmt(t)}</text>)}</g>
      <g>{buckets.filter((_, i) => i % every === 0).map(b => <text key={b.key} className="tick" x={X(b.key)} y={H - m.b + 17} textAnchor="middle">{brc(b.key)}</text>)}</g>
      {used.map(se => <path key={se.k} d={traco(val[se.k]) || undefined}
        style={{ fill: 'none', stroke: se.c, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' }} />)}
      <line x1={cx} x2={cx} y1={m.t} y2={H - m.b} style={{ stroke: 'var(--line-strong)', strokeWidth: 1, opacity: sel != null ? 1 : 0 }} />
      <g>{sel != null ? used.map(se => <circle key={se.k} cx={cx} cy={y(val[se.k][sel])} r={4}
        style={{ fill: se.c, stroke: 'var(--surface-raised)', strokeWidth: 2 }} />) : null}</g>
      <rect x={m.l - step / 2} y={m.t} width={W - m.l - m.r + step} height={H - m.b - m.t} style={{ fill: 'transparent' }}
        onPointerEnter={mira} onPointerMove={mira} onPointerDown={mira} onPointerLeave={ev => leaveTip(ev.nativeEvent)} />
    </svg>
  )
}
