// Aba ADRs: ADRs por dia/semana (barras, calor ou linhas), cor por status ou módulo, e a tabela do recorte.
import { useLayoutEffect, useMemo, useState } from 'react'
import type { Adr } from '../contract/schema'
import { MOD_COUNT, MOD_RANK, SERIES_DO_DS, TOP_GERAL } from '../data/status'
import { br } from '../lib/datas'
import { prefEscolha, prefSet } from '../lib/prefs'
import { cleanMd, fold, nfmt, plural } from '../lib/texto'
import { hideTip } from '../ui/tooltip'
import type { Opcao } from '../ui/controls'
import { Busca, ChipsDeSpecs, LinkObsidian, Seg, Selecao } from './comum'
import { Barras } from './graficos/Barras'
import { Calor } from './graficos/Calor'
import { AreaDoGrafico, CartaoDeGrafico, Legenda, TabelaDeDados } from './graficos/Cartao'
import { Linhas } from './graficos/Linhas'
import { baldes, periodoTxt, recorte, totaisPorSerie, type Grao, type Serie } from './graficos/periodos'

export const ADR_ST: Serie[] = [
  { k: 'aceito', l: 'Aceito', c: 'var(--c1)' }, { k: 'substituído', l: 'Substituído', c: 'var(--c2)' },
  { k: 'revertido', l: 'Revertido', c: 'var(--c3)' }, { k: 'proposto', l: 'Proposto', c: 'var(--c4)' },
  { k: 'outro', l: 'Outro / sem status', c: 'var(--c5)' }, { k: 'arquivado', l: 'Arquivado', c: 'var(--c-outros)' },
]
type Vista = 'barras' | 'calor' | 'linha'
const VISTAS: Opcao<Vista>[] = [{ v: 'barras', l: 'Barras', i: 'chart-column' }, { v: 'calor', l: 'Calor por dia', i: 'calendar-days' }, { v: 'linha', l: 'Linha', i: 'chart-line' }]
const PERIODOS = [{ v: '30', l: '30 d' }, { v: '90', l: '90 d' }, { v: 'tudo', l: 'Tudo' }]
const GRAOS: Opcao<Grao>[] = [{ v: 'dia', l: 'Dia' }, { v: 'semana', l: 'Semana' }]
const CORES: Opcao<'status' | 'modulo'>[] = [{ v: 'status', l: 'Status' }, { v: 'modulo', l: 'Módulo' }]
const STATUS: Opcao[] = [{ v: '', l: 'Todos os status' }, ...ADR_ST.map(s => ({ v: s.k, l: s.l }))]
const LIM = 300

/** módulos por frequência; a escolha que sumiu dos dados continua na lista (marcada, com 0) */
function modOpts(cur: string): Opcao[] {
  const mods = [...MOD_COUNT.entries()].sort((a, b) => b[1] - a[1]).map(e => ({ v: e[0], l: e[0] + ' (' + e[1] + ')' }))
  const o = [{ v: '', l: 'Todos os módulos' }, ...mods, { v: '(sem módulo)', l: '(sem módulo)' }]
  return cur && !o.some(x => x.v === cur) ? [...o, { v: cur, l: cur + ' (0)' }] : o
}
/* top 6 DO RECORTE visível (o design system tem seis séries, data-1 a data-6, e o resto vai em "Outros"); a cor
   segue o módulo, não a posição: quem está no top 6 geral tem sempre
   o seu slot de cor, e os demais do recorte ocupam os slots livres */
export function modSeries(inRange: Adr[]): { series: Serie[]; keyOf: (a: Adr) => string } {
  const c = new Map<string, number>()
  inRange.forEach(a => { if (a.modulo && a.modulo !== '(sem módulo)') c.set(a.modulo, (c.get(a.modulo) || 0) + 1) })
  const top = [...c.entries()].sort((a, b) => b[1] - a[1] || MOD_RANK.indexOf(a[0]) - MOD_RANK.indexOf(b[0])).slice(0, SERIES_DO_DS).map(e => e[0])
  const slot = new Map<string, number>()
  top.forEach(m => { const g = TOP_GERAL.indexOf(m); if (g >= 0) slot.set(m, g) })
  const usados = new Set(slot.values()), livres = [...Array(SERIES_DO_DS).keys()].filter(i => !usados.has(i))
  top.forEach(m => { if (!slot.has(m)) slot.set(m, livres.shift()!) })
  const series: Serie[] = top.slice().sort((a, b) => slot.get(a)! - slot.get(b)!).map(m => ({ k: m, l: m, c: 'var(--c' + (slot.get(m)! + 1) + ')' }))
  series.push({ k: '__outros', l: 'Outros módulos', c: 'var(--c-outros)' })
  const set = new Set(top)
  return { series, keyOf: a => set.has(a.modulo) ? a.modulo : '__outros' }
}
const keyStatus = (a: Adr) => a.status as string

export interface PropsAdrs { adrs: Adr[]; abrirSpec: (slug: string, el: HTMLElement) => void }

export function Adrs({ adrs, abrirSpec }: PropsAdrs) {
  const [vis, setVisEstado] = useState<Vista>(() => prefEscolha('vault-panel:adrs-vista', ['barras', 'calor', 'linha'], 'barras'))
  const setVis = (v: Vista) => { setVisEstado(v); prefSet('vault-panel:adrs-vista', v) }
  const [per, setPer] = useState('90')
  const [grao, setGrao] = useState<Grao>('dia')
  const [cor, setCor] = useState<'status' | 'modulo'>('status')
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')
  const [mod, setMod] = useState('')
  const [acum, setAcum] = useState(false)
  const [todos, setTodos] = useState(false)
  useLayoutEffect(() => { hideTip() }, [adrs, vis, per, grao, cor, q, st, mod, acum])   // o gráfico pode sair vazio
  const items = useMemo(() => adrs.filter(a => {
    if (st && a.status !== st) return false
    if (mod && a.modulo !== mod) return false
    if (q) {
      const hay = fold((a.num != null ? 'adr-' + a.num + ' ' : '') + a.titulo + ' ' + a.modulo + ' ' + a.arquivo)
      if (!fold(q).split(/\s+/).every(w => hay.includes(w))) return false
    }
    return true
  }), [adrs, st, mod, q])
  const { B, series, keyOf } = useMemo(() => {
    const R = recorte(items, per, grao)
    const ms = cor === 'status' ? { series: ADR_ST, keyOf: keyStatus } : modSeries(R.inRange)
    return { B: baldes(R, grao, ms.keyOf), ...ms }
  }, [items, per, grao, cor])
  const totais = totaisPorSerie(B.inRange, keyOf)
  const aprox = B.inRange.filter(a => a.data_aproximada).length, semData = items.filter(a => !a.data).length
  const rows = per === 'tudo' ? items : B.inRange
  const sorted = rows.slice().sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.num || 0) - (a.num || 0))
  return (
    <>
      <div className="vbar"><Seg rotulo="Visualização" opcoes={VISTAS} valor={vis} aoEscolher={setVis} /></div>
      <div className="filters">
        <Seg rotulo="Período" opcoes={PERIODOS} valor={per} aoEscolher={setPer} />
        <Seg rotulo="Agrupar por" opcoes={GRAOS} valor={grao} aoEscolher={setGrao} />
        <Seg rotulo="Cor por" opcoes={CORES} valor={cor} aoEscolher={setCor} />
        <Busca dica="Buscar ADR (número, título, módulo)…" valor={q} aoBuscar={setQ} />
        <Selecao rotulo="Status do ADR" opcoes={STATUS} valor={st} aoMudar={setSt} />
        <Selecao rotulo="Módulo" opcoes={modOpts(mod)} valor={mod} aoMudar={setMod} />
        <label className="chk" title="Linha que soma os ADRs desde o início do período" hidden={vis !== 'linha'}>
          <input type="checkbox" checked={acum} onChange={e => setAcum(e.target.checked)} />Acumulado
        </label>
      </div>
      <CartaoDeGrafico
        titulo={<>
          <h2>{vis === 'calor' ? 'ADRs por dia — mapa de calor'
            : 'ADRs por ' + (grao === 'dia' ? 'dia' : 'semana') + ', por ' + (cor === 'status' ? 'status' : 'módulo') + (vis === 'linha' && acum ? ' (acumulado)' : '')}</h2>
          <div className="sub">{plural(B.inRange.length, 'ADR ', 'ADRs ') + periodoTxt(per, grao, B.ini) + (grao === 'semana' ? ' · semana ISO (segunda a domingo), fuso de São Paulo' : '')}</div>
        </>}
        legenda={vis === 'calor' ? <span /> : <Legenda series={series} totais={totais} />}
        grafico={<AreaDoGrafico>{W => !B.inRange.length ? <p className="empty">Nenhum ADR no período com esses filtros.</p>
          : vis === 'calor' ? <Calor largura={W} items={B.inRange} series={series} keyOf={keyOf} ini={B.ini} />
          : vis === 'linha' ? <Linhas largura={W} buckets={B.buckets} series={series} grao={grao} acum={acum} />
          : <Barras largura={W} buckets={B.buckets} series={series} grao={grao} aria={'ADRs por ' + grao} />}</AreaDoGrafico>}
        rodape={(cor === 'modulo' ? 'Módulo = primeiro módulo da linha "Módulos afetados", com sinônimos e submódulos juntados (sinônimos em local.modules.json). Cor para os 8 mais frequentes do período (o módulo mantém a cor ao trocar o período); o resto em "Outros módulos". ' : 'Substituído vale mesmo quando o ADR também está arquivado; "Arquivado" = arquivado sem substituição. ') +
          (aprox ? aprox + ' ADR(s) sem dia exato contam no dia 01 do mês. ' : '') + (semData ? semData + ' ADR(s) sem data ficam fora do gráfico (aparecem na tabela em "Tudo").' : '')}
        tabela={<TabelaDeDados buckets={B.buckets} series={series} grao={grao} />}
      />
      <div className="card">
        <div className="chart-head"><div><h2>ADRs do recorte</h2><div className="sub">{plural(rows.length, 'ADR', 'ADRs') + ' · mais recentes primeiro'}</div></div></div>
        <div>{!rows.length ? <p className="empty">Nenhum ADR.</p> : <>
          <div className="scroll-x">
            <table className="rows">
              <thead><tr>{['Data', 'Nº', 'Título', 'Status', 'Módulo', 'Specs'].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
              <tbody>{(todos ? sorted : sorted.slice(0, LIM)).map(a => {
                const s = ADR_ST.find(x => x.k === a.status) || ADR_ST[4]
                const bruto = a.modulo_bruto && fold(a.modulo_bruto).replace(/[^a-z0-9]/g, '') !== fold(a.modulo).replace(/[^a-z0-9]/g, '')
                return (
                  <tr key={a.id}>
                    <td className="num" style={{ textAlign: 'left' }}>{br(a.data) + (a.data_aproximada ? ' ≈' : '')}</td>
                    <td className="num" style={{ textAlign: 'left' }}>{a.num != null ? 'ADR-' + a.num : '—'}</td>
                    <td className="t" title={a.arquivo}>{cleanMd(a.titulo).replace(/^ADR-0*\d+\s*[—–:-]+\s*/, '')} <LinkObsidian rel={'02_Memory/' + a.arquivo} nome={a.id} /></td>
                    <td><span className="badge"><span className="dot" style={{ background: s.c }} />{s.l}</span>{a.arquivado && a.status !== 'arquivado' ? <span className="src">arquivado</span> : null}</td>
                    <td className="m">{a.modulo}{bruto ? <span className="src">{a.modulo_bruto}</span> : null}</td>
                    <td><ChipsDeSpecs slugs={a.specs} abrirSpec={abrirSpec} /></td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
          {sorted.length > LIM && !todos ? <button type="button" className="btn" style={{ marginTop: 'var(--space-sm)' }} onClick={() => setTodos(true)}>Mostrar todos ({nfmt(sorted.length)})</button> : null}
        </>}</div>
      </div>
    </>
  )
}
