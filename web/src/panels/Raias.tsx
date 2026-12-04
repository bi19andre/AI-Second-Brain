// Trechos de uma raia de status em SVG (Linha do tempo e gaveta da spec), com a dica do trecho.
import type { ScaleTime } from 'd3-scale'
import type { PointerEvent } from 'react'
import { addD, br, dias, ds, pd } from '../lib/datas'
import { shortTitle } from '../lib/texto'
import { leaveTip, moveTip, showTip } from '../ui/tooltip'
import { stm } from '../ui/status'
import type { Trecho } from './raias'

function dica(ev: PointerEvent, titulo: string, g: Trecho): void {
  const n = dias(g.a, g.b)
  showTip(ev.nativeEvent, shortTitle(titulo), [
    { c: g.st === 'sem-historico' ? 'var(--line-strong)' : stm(g.st).c, v: stm(g.st).l, l: '' },
    { l: 'de ' + br(g.a) + ' a ' + br(ds(addD(pd(g.b), -1))) + ' · ' + n + (n === 1 ? ' dia' : ' dias') },
  ])
}

export function TrechosDaRaia({ titulo, x, y, altura: hgt, segs }:
  { titulo: string; x: ScaleTime<number, number>; y: number; altura: number; segs: Trecho[] }) {
  return <>{segs.map((g, i) => {
    const x0 = x(pd(g.a)), x1 = x(pd(g.b))
    const w = Math.max(1.5, x1 - x0 - (i < segs.length - 1 ? 2 : 0))
    const ev = {
      onPointerEnter: (e: PointerEvent) => dica(e, titulo, g), onPointerDown: (e: PointerEvent) => dica(e, titulo, g),
      onPointerMove: (e: PointerEvent) => moveTip(e.nativeEvent), onPointerLeave: (e: PointerEvent) => leaveTip(e.nativeEvent),
    }
    // "Sem status" = contorno tracejado: um cinza chapado some no fundo e se confunde com "Arquivada"
    return g.st === 'desconhecido'
      ? <rect key={i} x={x0 + 0.75} y={y + 0.75} width={Math.max(0.5, w - 1.5)} height={hgt - 1.5} rx={2}
          style={{ fill: 'var(--surface-raised)', stroke: 'var(--st-desconhecido)', strokeWidth: 1.5, strokeDasharray: '3 2' }} {...ev} />
      : <rect key={i} x={x0} y={y} width={w} height={hgt} rx={2} style={{ fill: stm(g.st).c }} {...ev} />
  })}</>
}
