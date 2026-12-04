// Aba Linha do tempo: uma raia por spec, da criação até hoje (ou até o arquivamento), cada trecho na cor do status
// vigente; a legenda troca as cores dos status (valem no painel inteiro).
import { useLayoutEffect, useMemo, useState } from 'react'
import { scaleUtc } from 'd3-scale'
import { utcMonday, utcMonth } from 'd3-time'
import type { Spec } from '../contract/schema'
import { HOJE } from '../data/status'
import { MESES, addD, br, brc, dias, ds, pd } from '../lib/datas'
import { fold, plural, shortTitle } from '../lib/texto'
import { ST_EDIT, ST_PADRAO, STC, stcLimpar, stcSet } from '../ui/coresDeStatus'
import { GROUPS, ST_LEGEND, stm } from '../ui/status'
import { hideTip } from '../ui/tooltip'
import { Amostra, Busca, Icone, Selecao } from './comum'
import { AreaDoGrafico } from './graficos/Cartao'
import { laneSegs, segSeq, type Raia } from './raias'
import { TrechosDaRaia } from './Raias'

const STATUS = [{ v: '', l: 'Todos os status atuais' }, ...GROUPS.map(g => ({ v: g.k, l: g.l }))]

/** legenda dos status; nos editáveis a bolinha é o seletor de cor */
function LegendaDeStatus() {
  const [, redesenha] = useState(0)
  const muda = () => redesenha(v => v + 1)
  return (
    <div className="legend">
      {ST_LEGEND.map(k => ST_EDIT.indexOf(k) < 0
        ? <span key={k}><Amostra k={k} classe="sw" />{stm(k).l}</span>
        : <label key={k} className="lgst" title={'Trocar a cor de ' + stm(k).l}>
            <input type="color" className="lgcor" value={STC[k] || ST_PADRAO[k] || '#888888'} aria-label={'Cor de ' + stm(k).l}
              onChange={e => { stcSet(k, e.target.value); muda() }} />{stm(k).l}
          </label>)}
      {Object.keys(STC).length ? <button type="button" className="btn" title="Volta as cores de fábrica dos status" onClick={() => { stcLimpar(); muda() }}>
        <Icone nome="rotate-ccw" />Cores padrão</button> : null}
    </div>
  )
}

interface Linha { s: Spec; L: Raia }

/** as raias na largura medida; no celular o título vai acima da raia (raia com a largura toda) */
function Raias({ W, list, abrirSpec }: { W: number; list: Linha[]; abrirSpec: (slug: string, el: HTMLElement) => void }) {
  const narrow = W < 640
  const lblW = narrow ? 0 : 260, laneW = narrow ? Math.max(120, W) : Math.max(120, W - lblW - 6)
  const minIni = list.reduce((m, r) => r.L.ini < m ? r.L.ini : m, HOJE)
  const x = scaleUtc().domain([pd(minIni), addD(pd(HOJE), 1)]).range([1, laneW - 1])
  const grid = narrow ? laneW + 'px' : lblW + 'px ' + laneW + 'px'
  const span = dias(minIni, HOJE)
  const ticks = span > 75 ? x.ticks(utcMonth.every(1)!) : x.ticks(utcMonday.every(span > 30 ? 2 : 1)!)
  const tfmt = (t: Date, i: number) => span > 75 ? MESES[t.getUTCMonth()] + ((t.getUTCMonth() === 0 || i === 0) && laneW > 420 ? ' ' + t.getUTCFullYear() : '') : brc(ds(t))
  const hdr = document.querySelector<HTMLElement>('header.top')
  const stickyTop = hdr && getComputedStyle(hdr).position === 'sticky' ? hdr.offsetHeight : 0
  const xHoje = x(pd(HOJE))
  let lastX = -1e9
  const rotulos = ticks.flatMap((t, i) => {
    const xx = x(t), lbl = tfmt(t, i), wlab = lbl.length * 6.2
    const left = xx < wlab / 2 ? xx : xx - wlab / 2
    if (left < lastX + 8 || xx + wlab / 2 > xHoje - 30) return []
    lastX = left + wlab
    return [<text key={i} x={xx} y={16} textAnchor={xx < wlab / 2 ? 'start' : 'middle'} className="tick">{lbl}</text>]
  })
  const rh = narrow ? 18 : 24, ry = narrow ? 3 : 6
  return <>
    <div className="tl-axis" style={{ gridTemplateColumns: grid, top: stickyTop + 'px' }}>
      {!narrow ? <div className="flabel" style={{ padding: '0 0 var(--space-xs)' }}>Spec</div> : null}
      <svg width={laneW} height={26} aria-hidden="true">{rotulos}<text x={xHoje} y={16} textAnchor="end" className="tick">hoje</text></svg>
    </div>
    <div className="tl-rows">
      {!narrow ? <>
        {ticks.map((t, i) => <div key={i} className="tl-over grid" style={{ left: (lblW + x(t)) + 'px' }} />)}
        <div className="tl-over today" style={{ left: (lblW + x(pd(HOJE))) + 'px' }} />
      </> : null}
      {list.map(({ s, L }) => (
        <div key={s.slug} className={'tl-row' + (narrow ? ' narrow' : '')} style={narrow ? undefined : { gridTemplateColumns: grid }}>
          <div className="lbl"><button type="button" className="link" title={shortTitle(s.titulo) + ' · ' + s.slug}
            onClick={e => abrirSpec(s.slug, e.currentTarget)}>{shortTitle(s.titulo)}</button></div>
          <svg width={laneW} height={rh} role="img" aria-label={shortTitle(s.titulo) + ': ' + L.segs.map(g => stm(g.st).l + ' desde ' + br(g.a)).join(', ')}>
            {narrow ? <>   {/* grade e "hoje" dentro de cada raia (sem sobrepor o título) */}
              {ticks.map((t, i) => <line key={i} x1={x(t)} x2={x(t)} y1={0} y2={rh} style={{ stroke: 'var(--line)', strokeWidth: 1 }} />)}
              <line x1={xHoje} x2={xHoje} y1={0} y2={rh} style={{ stroke: 'var(--ink-muted)', strokeWidth: 1 }} />
            </> : null}
            <TrechosDaRaia titulo={s.titulo} x={x} y={ry} altura={12} segs={L.segs} />
            {s.arquivada ? <line x1={x(pd(L.endX)) + 2} x2={x(pd(L.endX)) + 2} y1={ry - 3} y2={ry + 15}
              style={{ stroke: 'var(--st-arquivada)', strokeWidth: 2, strokeLinecap: 'round' }} /> : null}
          </svg>
        </div>
      ))}
    </div>
  </>
}

export interface PropsLinha { specs: Spec[]; historicoInicio: string | null; abrirSpec: (slug: string, el: HTMLElement) => void }

export function LinhaDoTempo({ specs, historicoInicio, abrirSpec }: PropsLinha) {
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')
  const [arq, setArq] = useState(false)
  const [tabela, setTabela] = useState(false)
  useLayoutEffect(() => { hideTip() }, [specs, q, st, arq])
  const list = useMemo(() => specs.filter(s => {
    if (!arq && s.arquivada) return false
    if (st) { const g = GROUPS.find(g => g.k === st); if (g && !g.st.includes(s.status)) return false }
    if (q && !fold(s.slug + ' ' + s.titulo).includes(fold(q))) return false
    return true
  }).map(s => ({ s, L: laneSegs(s) })).sort((a, b) => a.L.ini.localeCompare(b.L.ini) || a.s.slug.localeCompare(b.s.slug)), [specs, q, st, arq])
  return <>
    <div className="filters">
      <Busca dica="Buscar spec…" valor={q} aoBuscar={setQ} />
      <Selecao rotulo="Filtrar por status atual" opcoes={STATUS} valor={st} aoMudar={v => { setSt(v); if (v === 'arquivada') setArq(true) }} />
      <label className="chk"><input type="checkbox" checked={arq} onChange={e => setArq(e.target.checked)} />Incluir arquivadas</label>
      <span className="count" aria-live="polite">{plural(list.length, 'spec', 'specs')}</span>
    </div>
    <div className="card">
      <div className="chart-head">
        <div><h2>Status de cada spec ao longo do tempo</h2>
          <div className="sub">Uma raia por spec, da criação até hoje (ou até o arquivamento). Cada trecho tem a cor do status vigente. Ordem: data de criação.</div></div>
        <button type="button" className="btn" aria-expanded={tabela} onClick={() => setTabela(!tabela)}>{tabela ? 'Ocultar tabela' : 'Ver como tabela'}</button>
      </div>
      <LegendaDeStatus />
      <AreaDoGrafico classe="tl" minimo={0}>{W => list.length
        ? <Raias W={W} list={list} abrirSpec={abrirSpec} />
        : <p className="empty">Nenhuma spec com esses filtros.</p>}</AreaDoGrafico>
      <p className="caption">{'O histórico vem dos commits da cópia do vault no repositório' + (historicoInicio ? ' (desde ' + br(historicoInicio) + ')' : '') +
        '; trecho hachurado = a spec já existia, mas antes da 1ª versão no histórico. Criação de quem já existia no início do histórico: a linha "Data:" da própria spec; sem ela, o dia 01 do mês no nome ("≈").'}</p>
      <div hidden={!tabela}>
        <div className="scroll-x">
          <table className="rows">
            <thead><tr>{['Spec', 'Criada em', 'Status ao longo do tempo'].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>{list.map(r => (
              <tr key={r.s.slug}><td className="t">{shortTitle(r.s.titulo)}</td>
                <td className="num" style={{ textAlign: 'left' }}>{br(r.s.criada_em) + (r.s.criada_aproximada ? ' ≈' : '')}</td>
                <td className="t">{segSeq(r.L, r.s)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </div>
  </>
}
