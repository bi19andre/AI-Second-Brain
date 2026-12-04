// Aba Anotações: notas de sessão e anotações por dia/semana, a tabela do recorte e os marcadores de pendências.
import { useLayoutEffect, useMemo, useState } from 'react'
import type { Nota } from '../contract/schema'
import { br } from '../lib/datas'
import { notaRel } from '../lib/obsidian'
import { fold, plural } from '../lib/texto'
import { hideTip } from '../ui/tooltip'
import { Busca, ChipsDeSpecs, LinkObsidian, Seg, Selecao } from './comum'
import { Barras } from './graficos/Barras'
import { AreaDoGrafico, CartaoDeGrafico, Legenda, TabelaDeDados } from './graficos/Cartao'
import { baldes, periodoTxt, recorte, totaisPorSerie, type Grao, type Serie } from './graficos/periodos'

export const NOTE_SERIES: Serie[] = [{ k: 'sessao', l: 'Nota de sessão', c: 'var(--c1)' }, { k: 'anotacao', l: 'Anotação', c: 'var(--c2)' }]
const PERIODOS = [{ v: '30', l: '30 d' }, { v: '90', l: '90 d' }, { v: 'tudo', l: 'Tudo' }]
const GRAOS: { v: Grao; l: string }[] = [{ v: 'dia', l: 'Dia' }, { v: 'semana', l: 'Semana' }]
const TIPOS = [{ v: '', l: 'Sessão e anotação' }, { v: 'sessao', l: 'Só notas de sessão' }, { v: 'anotacao', l: 'Só anotações' }]
const porData = (a: Nota, b: Nota) => (b.data || '').localeCompare(a.data || '')

export interface PropsNotas { notas: Nota[]; abrirSpec: (slug: string, el: HTMLElement) => void }

export function Notas({ notas, abrirSpec }: PropsNotas) {
  const [per, setPer] = useState('tudo')
  const [grao, setGrao] = useState<Grao>('dia')
  const [q, setQ] = useState('')
  const [tipo, setTipo] = useState('')
  useLayoutEffect(() => { hideTip() }, [notas, per, grao, q, tipo])   // o gráfico pode sair vazio
  const items = useMemo(() => notas.filter(n => !n.pendencias && (!tipo || n.tipo === tipo) &&
    (!q || fold(n.titulo + ' ' + n.arquivo + ' ' + (n.specs || []).join(' ')).includes(fold(q)))), [notas, tipo, q])
  const B = useMemo(() => baldes(recorte(items, per, grao), grao, n => n.tipo), [items, per, grao])
  const totais = totaisPorSerie(B.inRange, n => n.tipo)
  const rows = (per === 'tudo' ? items : B.inRange).slice().sort((a, b) => porData(a, b) || a.id.localeCompare(b.id))
  const pend = notas.filter(n => n.pendencias).sort(porData)
  return (
    <>
      <div className="filters">
        <Seg rotulo="Período" opcoes={PERIODOS} valor={per} aoEscolher={setPer} />
        <Seg rotulo="Agrupar por" opcoes={GRAOS} valor={grao} aoEscolher={setGrao} />
        <Busca dica="Buscar nota…" valor={q} aoBuscar={setQ} />
        <Selecao rotulo="Tipo" opcoes={TIPOS} valor={tipo} aoMudar={setTipo} />
      </div>
      <CartaoDeGrafico
        titulo={<>
          <h2>Anotações por {grao === 'dia' ? 'dia' : 'semana'}</h2>
          <div className="sub">{plural(B.inRange.length, 'nota ', 'notas ') + periodoTxt(per, grao, B.ini) + ' · sessão = nota do inbox (viva ou já consolidada) · anotação = 04_Anotações'}</div>
        </>}
        legenda={<Legenda series={NOTE_SERIES} totais={totais} />}
        grafico={<AreaDoGrafico>{W => B.inRange.length
          ? <Barras largura={W} buckets={B.buckets} series={NOTE_SERIES} grao={grao} aria={'Anotações por ' + grao} />
          : <p className="empty">Nenhuma nota no período com esses filtros.</p>}</AreaDoGrafico>}
        rodape="Data da nota de sessão = prefixo AAAA-MM-DD do nome; da anotação = 1ª aparição no git (ou data do arquivo)."
        tabela={<TabelaDeDados buckets={B.buckets} series={NOTE_SERIES} grao={grao} />}
      />
      <div className="card">
        <div className="chart-head"><div><h2>Notas do recorte</h2><div className="sub">{plural(rows.length, 'nota', 'notas') + ' · mais recentes primeiro'}</div></div></div>
        <div>{rows.length ? (
          <div className="scroll-x">
            <table className="rows">
              <thead><tr>{['Data', 'Título', 'Tipo', 'Situação', 'Specs'].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
              <tbody>{rows.map(n => {
                const s = NOTE_SERIES.find(x => x.k === n.tipo)!
                return (
                  <tr key={n.id}>
                    <td className="num" style={{ textAlign: 'left' }}>{br(n.data)}</td>
                    <td className="t" title={n.arquivo}>{n.titulo} <LinkObsidian rel={notaRel(n)} nome={n.titulo} /></td>
                    <td><span className="badge"><span className="dot" style={{ background: s.c }} />{s.l}</span></td>
                    <td>{n.tipo === 'sessao' ? (n.consolidada ? 'consolidada' : 'no inbox') : '—'}</td>
                    <td><ChipsDeSpecs slugs={n.specs} abrirSpec={abrirSpec} /></td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
        ) : <p className="empty">Nenhuma nota.</p>}</div>
      </div>
      <div className="card" hidden={!pend.length}>{pend.length ? <>
        <h2>Marcadores de pendências (fora dos gráficos)</h2>
        <p className="caption" style={{ marginTop: 'var(--spacing-2xs)' }}>Arquivos *PENDENCIAS* do inbox: listas de trabalho em aberto, não notas de sessão.</p>
        <ul className="mini">{pend.map(n => (
          <li key={n.id}><span className="d">{br(n.data)}</span><span>{n.titulo} <LinkObsidian rel={notaRel(n)} nome={n.titulo} /><span className="via">{n.consolidada ? 'já saiu do inbox' : 'no inbox'}</span></span></li>
        ))}</ul>
      </> : null}</div>
    </>
  )
}
