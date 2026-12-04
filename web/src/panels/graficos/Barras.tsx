// Barras empilhadas por período (dia ou semana), uma cor por série; dica com a divisão do período.
import { useCallback, useLayoutEffect, useState, type PointerEvent } from 'react'
import { max } from 'd3-array'
import { scaleBand, scaleLinear } from 'd3-scale'
import { brc } from '../../lib/datas'
import { nfmt } from '../../lib/texto'
import { hideTip, leaveTip, showTip } from '../../ui/tooltip'
import { tituloDoBalde, type Balde, type Grao, type Serie } from './periodos'

/** caminho de uma barra; r > 0 arredonda só o topo */
export function barPath(x: number, y: number, w: number, hh: number, r: number): string {
  if (r <= 0) return 'M' + x + ',' + y + 'h' + w + 'v' + hh + 'h' + (-w) + 'Z'
  return 'M' + x + ',' + (y + hh) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) +
    'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + hh) + 'Z'
}

export function Barras({ largura: W, buckets, series, grao, aria }:
  { largura: number; buckets: Balde[]; series: Serie[]; grao: Grao; aria: string }) {
  const [hov, setHov] = useState<string | null>(null)
  /* a MESMA função a cada movimento: a dica chama a de antes quando o dono muda, e trocá-la apagaria o realce */
  const sai = useCallback(() => setHov(null), [])
  useLayoutEffect(() => { hideTip(); setHov(null) }, [buckets, series])   // dados novos: a dica do período antigo sai
  const H = 250, m = { t: 22, r: 8, b: 28, l: 36 }
  const x = scaleBand<string>().domain(buckets.map(b => b.key)).range([m.l, W - m.r]).paddingInner(buckets.length > 60 ? 0.2 : 0.3).paddingOuter(0.1)
  const bw = Math.max(1, Math.min(24, x.bandwidth())), off = (x.bandwidth() - bw) / 2
  const maxT = max(buckets, b => b.total) || 0
  const y = scaleLinear().domain([0, Math.max(1, maxT)]).nice().range([H - m.b, m.t])
  const yt = y.ticks(Math.min(5, y.domain()[1])).filter(Number.isInteger)
  const X = (k: string) => x(k)!
  const lead = (x.step() - x.bandwidth()) / 2
  const every = Math.max(1, Math.ceil(44 / x.step()))
  const mb = maxT > 0 ? buckets.reduce((a, b) => b.total > a.total ? b : a) : null
  return (
    <svg width={W} height={H} role="img" aria-label={aria}>
      <g>{yt.map(t => <line key={t} x1={m.l} x2={W - m.r} y1={Math.round(y(t)) + .5} y2={Math.round(y(t)) + .5}
        style={{ stroke: t === 0 ? 'var(--line-strong)' : 'var(--line)', strokeWidth: 1 }} />)}</g>
      <g>{yt.map(t => <text key={t} className="tick" x={m.l - 7} y={y(t)} dy="0.32em" textAnchor="end">{nfmt(t)}</text>)}</g>
      <rect x={hov != null ? X(hov) - lead : undefined} y={m.t - 8} height={H - m.b - m.t + 8} width={x.step()} rx={3}
        style={{ fill: 'var(--hover)', opacity: hov != null ? 1 : 0 }} />
      <g>{buckets.flatMap(b => {
        const segs = series.filter(s => (b.values[s.k] || 0) > 0)
        let cum = 0
        return segs.map((s, i) => {
          const v = b.values[s.k], yb = y(cum), yt2 = y(cum + v); cum += v
          const top = yt2
          let bot = yb - (i > 0 ? 2 : 0)
          if (bot - top < 1) bot = top + 1
          const isTop = i === segs.length - 1
          return <path key={b.key + '\u0001' + s.k} d={barPath(X(b.key) + off, top, bw, bot - top, isTop ? Math.min(4, bw / 2, bot - top) : 0)} style={{ fill: s.c }} />
        })
      })}</g>
      <g>{buckets.filter((_, i) => i % every === 0).map(b => (
        <text key={b.key} className="tick" x={X(b.key) + x.bandwidth() / 2} y={H - m.b + 17} textAnchor="middle">{brc(b.key)}</text>
      ))}</g>
      {mb ? <text className="vlabel" x={X(mb.key) + x.bandwidth() / 2} y={y(mb.total) - 6} textAnchor="middle">{nfmt(mb.total)}</text> : null}
      <g>{buckets.map(b => {
        const dica = (ev: PointerEvent) => {
          setHov(b.key)
          const rows = series.filter(s => b.values[s.k]).map(s => ({ c: s.c, v: b.values[s.k], l: s.l })).reverse()
          showTip(ev.nativeEvent, tituloDoBalde(b, grao), rows.length ? rows : [{ l: 'nenhum' }], rows.length > 1 ? b.total : null, sai)
        }
        return <rect key={b.key} x={X(b.key) - lead} y={m.t - 8} width={x.step()} height={H - m.b - m.t + 8} style={{ fill: 'transparent' }}
          onPointerEnter={dica} onPointerDown={dica} onPointerMove={dica} onPointerLeave={e => leaveTip(e.nativeEvent)} />
      })}</g>
    </svg>
  )
}
