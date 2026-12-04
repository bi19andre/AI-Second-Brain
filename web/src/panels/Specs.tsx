// Página Specs: o mesmo recurso em duas visualizações, escolhida na barra e salva neste navegador: o kanban das
// etapas (não iniciadas, em desenvolvimento, finalizadas) e a tabela de andamento (indicadores por status, filtros e
// uma linha por spec, agrupada por status). Os filtros de cada vista ficam aqui e sobrevivem à troca de vista.
import { useState, type ReactNode } from 'react'
import type { Spec, Status } from '../contract/schema'
import { HOJE } from '../data/status'
import { br, pd } from '../lib/datas'
import { prefEscolha, prefSet } from '../lib/prefs'
import { fold, nfmt, plural, shortTitle } from '../lib/texto'
import { GROUPS, stm } from '../ui/status'
import { Alerta, Amostra, Busca, Icone, LinkObsidian, Seg, Selecao, Selo } from './comum'
import { critSeries, pctOf } from './andamento'

type Regras = Status['regras']
type AbrirSpec = (slug: string, el: HTMLElement) => void
export interface PropsSpecs {
  specs: Spec[]; regras: Regras; abrirSpec: AbrirSpec
  /** a spec ainda não tem nó no grafo (o botão "Ver no grafo" fica desligado) */
  foraDoGrafo: (slug: string) => boolean
  verNoGrafo: (slug: string) => void
}

type Vista = 'kanban' | 'tabela'
const VISTAS = [{ v: 'kanban' as const, l: 'Kanban', i: 'square-kanban' }, { v: 'tabela' as const, l: 'Tabela', i: 'table' }]

export function Specs(p: PropsSpecs) {
  const [vista, setVistaEstado] = useState<Vista>(() => prefEscolha('vault-panel:specs-vista', ['kanban', 'tabela'], 'kanban'))
  const setVista = (v: Vista) => { setVistaEstado(v); prefSet('vault-panel:specs-vista', v) }
  const [kan, setKan] = useState(() => ({ q: '', arq: prefEscolha('vault-panel:kanban-arquivadas', ['1', '0'], '0') === '1' }))
  const [tab, setTab] = useState({ q: '', st: '', arq: false })
  return <>
    <div className="vbar"><Seg rotulo="Visualização" opcoes={VISTAS} valor={vista} aoEscolher={setVista} /></div>
    <div id="v-kanban" hidden={vista !== 'kanban'}>{vista === 'kanban' ? <Kanban {...p} f={kan} setF={setKan} /> : null}</div>
    <div id="v-tabela" hidden={vista !== 'tabela'}>{vista === 'tabela' ? <Tabela {...p} f={tab} setF={setTab} /> : null}</div>
  </>
}

/* ── kanban, na ordem do fluxo; estudos, guias e "sem status" não são etapa: ficam fora (contados) ── */
const etapas = (arq: boolean) => [
  { k: 'nao', st: 'rascunho', l: 'Não iniciadas', um: 'não iniciada', varios: 'não iniciadas', f: (s: Spec) => !s.arquivada && (s.status === 'rascunho' || s.status === 'aprovada') },
  { k: 'dev', st: 'em-desenvolvimento', l: 'Em desenvolvimento', um: 'em desenvolvimento', varios: 'em desenvolvimento', f: (s: Spec) => !s.arquivada && s.status === 'em-desenvolvimento' },
  { k: 'fim', st: 'implementada', l: 'Finalizadas', um: 'finalizada', varios: 'finalizadas', f: (s: Spec) => s.arquivada ? arq : s.status === 'implementada' },
]
const ordemDaEtapa = (a: Spec, b: Spec) => pctOf(b) - pctOf(a) || (a.dias_parada || 0) - (b.dias_parada || 0) || a.titulo.localeCompare(b.titulo, 'pt-BR')
const maisRecente = (a: Spec, b: Spec) => String(b.arquivado_em || b.ultima_atividade || '').localeCompare(String(a.arquivado_em || a.ultima_atividade || '')) ||
  a.titulo.localeCompare(b.titulo, 'pt-BR')

function Kanban({ specs, abrirSpec, foraDoGrafo, verNoGrafo, f, setF }:
  PropsSpecs & { f: { q: string; arq: boolean }; setF: (f: { q: string; arq: boolean }) => void }) {
  const passa = (s: Spec) => !f.q || fold(s.titulo).indexOf(fold(f.q)) >= 0 || fold(s.slug).indexOf(fold(f.q)) >= 0
  const E = etapas(f.arq)
  const grupos = E.map(g => { const todas = specs.filter(g.f); return { g, n: todas.length, rows: todas.filter(passa).sort(g.k === 'fim' ? maisRecente : ordemDaEtapa) } })
  const fora = specs.filter(s => !s.arquivada && !E.some(g => g.f(s)))
  const nEst = fora.filter(s => s.status === 'estudo' || s.status === 'guia').length, nSem = fora.length - nEst
  const nArq = specs.filter(s => s.arquivada).length
  const conta = grupos.map(x => plural(x.n, x.g.um, x.g.varios)).join(' · ') +
    (!f.arq && nArq ? ' (+' + nfmt(nArq) + ' arquivadas)' : '') +
    (fora.length ? ' · fora do quadro: ' + [nEst ? plural(nEst, 'estudo ou guia', 'estudos e guias') : null, nSem ? plural(nSem, 'sem status', 'sem status') : null].filter(Boolean).join(', ') : '')
  return <>
    <div className="filters">
      <Busca dica="Filtrar specs…" valor={f.q} aoBuscar={q => setF({ ...f, q })} />
      <label className="chk"><input type="checkbox" checked={f.arq} onChange={e => {
        setF({ ...f, arq: e.target.checked }); prefSet('vault-panel:kanban-arquivadas', e.target.checked ? '1' : '0')
      }} />Incluir arquivadas em Finalizadas</label>
      <span className="count" aria-live="polite">{conta}</span>
    </div>
    <div className="saboard">
      {grupos.map(x => (
        <section key={x.g.k} className="sacol" aria-label={x.g.l}>
          <h2><Amostra k={x.g.st} />{x.g.l}<span className="cnt">{nfmt(x.rows.length)}</span></h2>
          {!x.rows.length ? <p className="empty">{f.q ? 'Nada casa com o filtro.' : 'Nenhuma.'}</p> : null}
          {x.rows.map(s => <CartaoDaSpec key={s.slug} s={s} abrirSpec={abrirSpec} fora={foraDoGrafo(s.slug)} verNoGrafo={verNoGrafo} />)}
        </section>
      ))}
    </div>
    <p className="caption">Clique numa spec para ver o andamento; o botão <Icone nome="orbit" /> leva até ela no grafo.</p>
  </>
}

function CartaoDaSpec({ s, abrirSpec, fora, verNoGrafo }: { s: Spec; abrirSpec: AbrirSpec; fora: boolean; verNoGrafo: (slug: string) => void }) {
  const p = s.andamento_pct, t = shortTitle(s.titulo)
  return (
    <div className="fitem">
      <button type="button" className="fpick" title="Andamento da spec" onClick={e => abrirSpec(s.slug, e.currentTarget)}>
        <span className="ft">{t}</span>
        <span className="fmeta">
          {p == null ? <span className="dim">{s.arquivada ? 'arquivada' : 'sem estimativa'}</span>
            : <span className="fbar" role="img" aria-label={p + '% de andamento'}><span style={{ width: Math.max(2, p) + '%' }} /></span>}
          {p == null ? null : <span className="fp">{(s.andamento_fonte === '_INDEX' ? '~' : '') + p + '%'}</span>}
          {s.arquivada && p != null ? <span className="dim">arquivada</span> : null}
          <span className={'fd' + (s.parada ? ' warn' : '')} title={s.dias_parada == null ? undefined : 'Sem atividade há ' + s.dias_parada + ' dias'}>
            {s.dias_parada == null ? '' : (s.dias_parada === 0 ? 'hoje' : s.dias_parada + ' d')}</span>
        </span>
      </button>
      <button type="button" className="btn ic fmore" disabled={fora} aria-label={'Ver ' + t + ' no grafo'}
        title={fora ? 'Esta spec ainda não está no grafo' : 'Ver no grafo'} onClick={() => verNoGrafo(s.slug)}><Icone nome="orbit" /></button>
    </div>
  )
}

/* ── tabela de andamento ── */
interface FiltroDaTabela { q: string; st: string; arq: boolean }
function passaNaTabela(s: Spec, f: FiltroDaTabela): boolean {
  if (!f.arq && s.arquivada) return false
  if (f.st === 'parada') { if (!s.parada) return false }
  else if (f.st) { const g = GROUPS.find(g => g.k === f.st); if (g && !g.st.includes(s.status)) return false }
  if (f.q) {
    const hay = fold([s.slug, s.titulo, s.index ? s.index.tag : '', s.status_texto].join(' '))
    if (!fold(f.q).split(/\s+/).every(w => hay.includes(w))) return false
  }
  return true
}
const COLS = ['Spec', 'Status', 'Andamento', 'Critérios', 'Criada em', 'Última atividade', 'Parada', 'Caixas no tempo']
const CCLS = [undefined, 'c-st', undefined, 'num', 'c-opt', undefined, 'num', undefined]

function Tabela({ specs, regras, abrirSpec, f, setF }: PropsSpecs & { f: FiltroDaTabela; setF: (f: FiltroDaTabela) => void }) {
  const abertas = specs.filter(s => !s.arquivada)
  const kpis = GROUPS.filter(g => g.k !== 'arquivada').map(g => ({ g, c: abertas.filter(s => g.st.includes(s.status)).length }))
    .filter(x => x.c || x.g.k !== 'desconhecido')
  const escolhe = (st: string) => setF({ ...f, st, arq: st === 'arquivada' ? true : f.arq })
  const opts = [{ v: '', l: 'Todos os status' }, ...GROUPS.map(g => ({ v: g.k, l: g.l })), { v: 'parada', l: 'Paradas há mais de 30 dias' }]
  const list = specs.filter(s => passaNaTabela(s, f))
  const kpi = (k: string, l: string, val: number, marcas: ReactNode) =>
    <Kpi key={k} k={k} l={l} val={val} marcas={marcas} ativo={f.st === k} aoClicar={() => setF({ ...f, st: f.st === k ? '' : k })} />
  return <>
    <div className="kpis" role="group" aria-label="Specs abertas por status (clique para filtrar)">
      {kpis.map(({ g, c }) => kpi(g.k, g.l, c, g.st.map(k => <Amostra key={k} k={k} classe="sw" />)))}
      {kpi('parada', 'Paradas há mais de ' + regras.parada_dias + ' dias', specs.filter(s => s.parada).length, <Alerta />)}
    </div>
    <details className="method">
      <summary>{'Andamento = "~NN%" do _INDEX ou critérios marcados; parada = sem atividade há mais de ' + regras.parada_dias + ' dias. Como é calculado'}</summary>
      <ul>
        <li>{'Andamento: estimativa "~NN%" da tag do _INDEX (varredura mais recente) quando existe; "não iniciada" no _INDEX conta 0%; sem isso, critérios marcados ÷ total '}
          {'(caixas "- [x]" nas seções cujo título começa por Critérios ou Fase; se a spec não tem essas seções, no arquivo todo). Spec no ar sem nenhuma caixa marcada fica sem medida.'}</li>
        <li>{'Última atividade: a mais recente entre a mudança da spec, o ADR ligado e a nota ligada. Não contam a edição mecânica em lote (a mesma linha em '}
          {regras.linha_em_massa + ' ou mais specs no mesmo commit) nem a nota ou o ADR que cita ' + regras.ligacao_ampla + ' ou mais specs (auditoria, índice).'}</li>
        <li>Parada: só para rascunho, aprovada e em desenvolvimento. Estudo, guia e implementada não andam por natureza e aparecem em cinza.</li>
      </ul>
    </details>
    <div className="filters">
      <Busca dica="Buscar spec, tag ou status…" valor={f.q} aoBuscar={q => setF({ ...f, q })} />
      <Selecao id="spec-st" rotulo="Filtrar por status" opcoes={opts} valor={f.st} aoMudar={escolhe} />
      <label className="chk"><input type="checkbox" checked={f.arq} onChange={e => setF({ ...f, arq: e.target.checked })} />Incluir arquivadas</label>
      <span className="count" aria-live="polite">{nfmt(list.length) + (list.length === 1 ? ' spec' : ' specs')}</span>
    </div>
    <div className="card lst-wrap" style={{ padding: 'var(--space-xs) var(--space-sm)' }}>
      {!list.length ? <p className="empty">Nenhuma spec com esses filtros.</p> : (
        <table className="list">
          <thead><tr>{COLS.map((c, i) => <th key={c} className={CCLS[i]} scope="col">{c}</th>)}</tr></thead>
          {GROUPS.map(g => {
            const rows = list.filter(s => g.st.includes(s.status))
            if (!rows.length) return null
            rows.sort((a, b) => pctOf(b) - pctOf(a) || fold(a.titulo).localeCompare(fold(b.titulo)))
            return (
              <tbody key={g.k}>
                <tr className="grp"><th colSpan={8} scope="rowgroup">{g.l} <span className="gc">{'· ' + rows.length}</span></th></tr>
                {rows.map(s => <LinhaDaSpec key={s.slug} s={s} regras={regras} abrirSpec={abrirSpec} />)}
              </tbody>
            )
          })}
        </table>
      )}
    </div>
  </>
}

/** indicador por status: clicar filtra a tabela (de novo, desfaz) */
function Kpi({ k, l, val, marcas, ativo, aoClicar }: { k: string; l: string; val: number; marcas: ReactNode; ativo: boolean; aoClicar: () => void }) {
  return (
    <button type="button" className="kpi" data-k={k} aria-pressed={String(ativo) as 'true' | 'false'} onClick={aoClicar}>
      <span className="lbl">{marcas}{l}</span><span className="val">{nfmt(val)}</span>
    </button>
  )
}

function LinhaDaSpec({ s, regras, abrirSpec }: { s: Spec; regras: Regras; abrirSpec: AbrirSpec }) {
  const c = s.criterios, dp = s.dias_parada
  const fonte = s.ultima_atividade_fonte === 'spec' ? 'na spec' : s.ultima_atividade_fonte === 'nota' ? 'nota ligada' : (s.ultima_atividade_fonte || '')
  return (
    <tr className="row">
      <td className="main" data-label="Spec">
        <button type="button" className="link" onClick={e => abrirSpec(s.slug, e.currentTarget)}>{shortTitle(s.titulo)}</button>
        <div className="slug">{s.slug} <LinkObsidian rel={s.arquivo} nome={s.slug} /></div>
        {s.status_divergente && s.index
          ? <div className="note">{'No _INDEX: ' + stm(s.index.status).l.toLowerCase() + ' (o arquivo diz ' + stm(s.status).l.toLowerCase() + ')'}</div> : null}
        {s.arquivada && s.arquivado_em ? <div className="note">{'Arquivada em ' + br(s.arquivado_em)}</div> : null}
      </td>
      <td className="c-st" data-label="Status"><Selo k={s.status} /></td>
      <td data-label="Andamento"><Medidor s={s} /></td>
      <td className="num" data-label="Critérios"><span className="cellv">{c.total ? c.feitos + '/' + c.total : '—'}
        {c.total && c.base === 'arquivo' ? <span className="src">no arquivo</span> : null}</span></td>
      <td className="c-opt" data-label="Criada em" title={'Fonte: ' + (s.criada_fonte || '—') + (s.criada_aproximada ? ' (dia aproximado)' : '')}>
        {br(s.criada_em) + (s.criada_aproximada ? ' ≈' : '')}</td>
      <td data-label="Última atividade"><span className="cellv">{br(s.ultima_atividade)}{fonte ? <span className="src">{fonte}</span> : null}</span></td>
      <td className="num" data-label="Parada">
        {dp == null ? '—'
          : s.parada ? <span className="stale" title={'Sem atividade há ' + dp + ' dias (acima de ' + regras.parada_dias + ')'}><Alerta />{dp + ' d'}</span>
          : <span className={s.conta_parada ? undefined : 'dim'} title={s.conta_parada ? undefined : 'Estudo, guia, implementada e arquivada não contam como paradas'}>{dp + ' d'}</span>}
      </td>
      <td data-label="Caixas no tempo"><Faisca s={s} /></td>
    </tr>
  )
}

/** barra de andamento com a fonte da medida */
function Medidor({ s }: { s: Spec }) {
  if (s.andamento_pct == null)
    return <span className="dim cellv">—<span className="src">{s.arquivada ? 'arquivada' : (s.andamento_fonte || 'sem medida')}</span></span>
  const p = Math.max(0, Math.min(100, s.andamento_pct))
  const approx = s.andamento_fonte === '_INDEX'
  const src = s.andamento_fonte === '_INDEX' ? '_INDEX' : s.andamento_fonte === 'critérios' ? 'critérios' : '_INDEX: não iniciada'
  return (
    <div>
      <div className="meter" role="img" aria-label={(approx ? 'cerca de ' : '') + p + '% (' + src + ')'}>
        <div className="track"><div className="fill" style={{ width: p + '%' }} /></div>
        <span className="pct">{(approx ? '~' : '') + p + '%'}</span>
      </div>
      <span className="src">{src}</span>
    </div>
  )
}

/** caixas marcadas no arquivo ao longo do tempo, em degraus, da criação até hoje */
function Faisca({ s }: { s: Spec }) {
  const pts = critSeries(s).filter(p => p.t > 0)
  if (!pts.length) return <span className="dim">—</span>
  const W = 92, H = 24, pad = 3
  const a = pd(s.criada_em && s.criada_em < pts[0].d ? s.criada_em : pts[0].d).getTime(), b = pd(HOJE).getTime()
  const X = (d: string) => pad + (b > a ? (pd(d).getTime() - a) / (b - a) : 1) * (W - 2 * pad)
  const Y = (v: number) => H - pad - v * (H - 2 * pad)
  let dstr = ''
  pts.forEach((p, i) => {
    const x = X(p.d), y = Y(p.f / p.t)
    if (i === 0) dstr += 'M' + x.toFixed(1) + ',' + y.toFixed(1)
    else dstr += 'H' + x.toFixed(1) + 'V' + y.toFixed(1)
  })
  const first = pts[0], last = pts[pts.length - 1]
  dstr += 'H' + (W - pad)
  const rot = 'Caixas marcadas no arquivo: de ' + Math.round(100 * first.f / first.t) + '% em ' + br(first.d) + ' a ' + Math.round(100 * last.f / last.t) + '% hoje'
  return (
    <svg width={W} height={H} className="spark" role="img" aria-label={rot}>
      <line x1={pad} x2={W - pad} y1={H - pad + 0.5} y2={H - pad + 0.5} style={{ stroke: 'var(--line)', strokeWidth: 1 }} />
      <path d={dstr} style={{ fill: 'none', stroke: 'var(--ink-muted)', strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' }} />
      <circle cx={W - pad} cy={Y(last.f / last.t)} r={3} style={{ fill: 'var(--accent)', stroke: 'var(--surface-raised)', strokeWidth: 1.5 }} />
      <title>{rot}</title>
    </svg>
  )
}
