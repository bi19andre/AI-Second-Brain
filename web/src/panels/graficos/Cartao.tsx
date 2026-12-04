// Cartão de gráfico: título, "Ver como tabela", legenda, área do gráfico (mede a própria largura), legenda de rodapé e
// a tabela gêmea do gráfico.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { nfmt } from '../../lib/texto'
import { tituloDoBalde, type Balde, type Grao, type Serie } from './periodos'

export function CartaoDeGrafico({ titulo, legenda, grafico, rodape, tabela }:
  { titulo: ReactNode; legenda: ReactNode; grafico: ReactNode; rodape: string; tabela: ReactNode }) {
  const [aberta, setAberta] = useState(false)
  return (
    <div className="card">
      <div className="chart-head">
        <div>{titulo}</div>
        <button type="button" className="btn" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>{aberta ? 'Ocultar tabela' : 'Ver como tabela'}</button>
      </div>
      <div>{legenda}</div>
      {grafico}
      <p className="caption">{rodape}</p>
      <div hidden={!aberta}>{tabela}</div>
    </div>
  )
}

/** a div do gráfico (div.chart no cartão): ele recebe a largura dela (mínimo 280 px) e redesenha quando ela muda */
export function AreaDoGrafico({ children, classe = 'chart', minimo = 280, id }:
  { children: (largura: number) => ReactNode; classe?: string; minimo?: number; id?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const mede = () => setW(el.clientWidth)
    mede()
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(mede)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div className={classe} id={id} ref={ref}>{children(Math.max(minimo, w))}</div>
}

export function Legenda({ series, totais }: { series: Serie[]; totais: Record<string, number> }) {
  return (
    <div className="legend">
      {series.filter(s => totais[s.k]).map(s => (
        <span key={s.k}><span className="sw" style={{ background: s.c }} />{s.l} <b>{nfmt(totais[s.k])}</b></span>
      ))}
    </div>
  )
}

/** tabela gêmea do gráfico: um período por linha (só os com registro), do mais recente ao mais antigo */
export function TabelaDeDados({ buckets, series, grao }: { buckets: Balde[]; series: Serie[]; grao: Grao }) {
  const used = series.filter(s => buckets.some(b => b.values[s.k]))
  return (
    <div className="scroll-x">
      <table className="data">
        <thead><tr><th>{grao === 'dia' ? 'Dia' : 'Semana (segunda a domingo)'}</th>{used.map(s => <th key={s.k} className="num">{s.l}</th>)}<th className="num">Total</th></tr></thead>
        <tbody>
          {buckets.filter(b => b.total).slice().reverse().map(b => (
            <tr key={b.key}><td>{tituloDoBalde(b, grao)}</td>{used.map(s => <td key={s.k} className="num">{nfmt(b.values[s.k] || 0)}</td>)}<td className="num">{nfmt(b.total)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
