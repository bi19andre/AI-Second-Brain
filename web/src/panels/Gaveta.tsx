// Gaveta lateral (diálogo modal): a da spec (fatos, linha do tempo de status, caixas marcadas × total, ADRs e notas
// ligados) e a do Método (como as leituras do grafo são calculadas). Uma gaveta por vez, numa ilha React no fim do
// body. Esc fecha, Tab fica preso dentro dela, e ao fechar o foco volta a quem abriu. Dados novos com a gaveta da
// spec aberta redesenham no lugar (manter = true): rolagem e foco ficam onde estavam.
import { useCallback, useLayoutEffect, useState, type PointerEvent, type ReactNode } from 'react'
import { max } from 'd3-array'
import { scaleLinear, scaleUtc } from 'd3-scale'
import { pointer } from 'd3-selection'
import { area, curveStepAfter, line } from 'd3-shape'
import type { Spec } from '../contract/schema'
import { ADR, D, HOJE, NOTA, SPEC } from '../data/status'
import { addD, br, brc, ds, pd } from '../lib/datas'
import { obsHref, notaRel } from '../lib/obsidian'
import { cleanMd, nfmt, plural, shortTitle } from '../lib/texto'
import { ST_LEGEND, stm } from '../ui/status'
import { hideTip, leaveTip, showTip } from '../ui/tooltip'
import { Amostra, Icone, LinkObsidian, montarIlha, Seg, Selo, type Ilha } from './comum'
import { critSeries } from './andamento'
import { AreaDoGrafico } from './graficos/Cartao'
import { laneSegs, segSeq } from './raias'
import { TrechosDaRaia } from './Raias'

/* ── controle: uma gaveta por vez ── */
let host: HTMLDivElement | null = null, ilha: Ilha | null = null
let aberta: { spec: string | null } | null = null
let quemAbriu: HTMLElement | null = null

const painel = () => host ? host.querySelector<HTMLElement>('.drawer') : null
function focaveis(dr: HTMLElement): HTMLElement[] {
  return [...dr.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(x => !(x as HTMLButtonElement).disabled && x.getClientRects().length)
}
function tecla(e: KeyboardEvent): void {
  const dr = painel(); if (!dr) return
  if (e.key === 'Escape') { fecharGaveta(); return }
  if (e.key !== 'Tab') return
  const f = focaveis(dr)
  if (!f.length) { e.preventDefault(); return }
  const first = f[0], last = f[f.length - 1], cur = document.activeElement
  if (e.shiftKey && (cur === first || !dr.contains(cur))) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && (cur === last || !dr.contains(cur))) { e.preventDefault(); first.focus() }
}
function desenha(el: ReactNode): void {
  if (!host) { host = document.createElement('div'); ilha = montarIlha(host) }
  if (host.parentNode !== document.body || document.body.lastElementChild !== host) document.body.appendChild(host)
  ilha!.render(el)
}
/** abre (ou, com manter, redesenha no lugar a que já está aberta) */
function abre(el: ReactNode, spec: string | null, quem: HTMLElement | null, manter: boolean): HTMLElement {
  const noLugar = manter && aberta !== null
  if (!noLugar) { fecharGaveta(true); quemAbriu = quem }
  aberta = { spec }
  desenha(el)
  const dr = painel()!
  if (!noLugar) {
    document.documentElement.classList.add('noscroll')
    document.addEventListener('keydown', tecla)
    dr.querySelector<HTMLElement>('.close')!.focus()
  }
  return dr
}

/** fecha a gaveta; sem silent, o foco volta a quem abriu (redesenhado, acha o equivalente pelo data-k) */
export function fecharGaveta(silent = false): void {
  if (!aberta) return
  hideTip()
  aberta = null
  ilha!.render(null)
  document.removeEventListener('keydown', tecla)
  document.documentElement.classList.remove('noscroll')
  if (!silent && quemAbriu) {
    let o: HTMLElement | null = quemAbriu
    if (!document.contains(o) && o.dataset && o.dataset.k) o = document.querySelector<HTMLElement>('[data-k="' + o.dataset.k + '"]')
    if (o && document.contains(o)) o.focus()
  }
}
/** slug da spec na gaveta aberta (null: fechada ou no Método) */
export function specDaGaveta(): string | null { return aberta ? aberta.spec : null }
/** o indicador ao vivo no topo da gaveta (o cabeçalho da página fica sob o scrim); quem o preenche é o modo ao vivo */
export function liveDaGaveta(): HTMLElement | null { return host ? host.querySelector<HTMLElement>('.drawer .drhead .live') : null }

function Moldura({ classe, rotulo, aoVivo, children }: { classe?: string; rotulo: string; aoVivo?: boolean; children: ReactNode }) {
  return <>
    <div className="scrim" onClick={() => fecharGaveta()} />
    <aside className={'drawer' + (classe ? ' ' + classe : '')} role="dialog" aria-modal="true" aria-labelledby={rotulo}>
      <div className="drhead">
        {aoVivo ? <span className="live" aria-live="off" /> : null}
        <button type="button" className="btn close" onClick={() => fecharGaveta()}><Icone nome="x" />Fechar</button>
      </div>
      {children}
    </aside>
  </>
}

/* ── gaveta da spec ── */
export interface OpcoesDaSpec {
  /** a spec tem nó no grafo: o botão "Ver no grafo" leva até ele */
  verNoGrafo: (() => void) | null
  /** modo ao vivo: a gaveta leva o indicador no topo */
  aoVivo: boolean
}
/** abre a gaveta da spec; slug que não existe (mais) só fecha a que estiver aberta */
export function abrirSpec(slug: string, quem: HTMLElement | null, o: OpcoesDaSpec, manter = false): void {
  const s = SPEC.get(slug)
  if (!s) { fecharGaveta(manter); return }
  abre(<Moldura rotulo="dr-title" aoVivo={o.aoVivo}><FichaDaSpec s={s} verNoGrafo={o.verNoGrafo} /></Moldura>, slug, quem, manter)
}

/** caixas: 'arquivo' = todas as caixas (fases/tarefas) · 'secoes' = só critérios de aceite/fases; vale até recarregar */
let baseDasCaixas: 'arquivo' | 'secoes' = 'arquivo'

function FichaDaSpec({ s, verNoGrafo }: { s: Spec; verNoGrafo: (() => void) | null }) {
  const [base, setBaseEstado] = useState(baseDasCaixas)
  const setBase = (v: 'arquivo' | 'secoes') => { baseDasCaixas = v; setBaseEstado(v) }
  const c = s.criterios, cb = s.checkboxes, regras = D.regras
  const fonteSt = s.status_fonte === 'frontmatter' ? 'frontmatter' : s.status_fonte === 'corpo' ? 'linha "Status" do corpo' : s.status_fonte === '_INDEX' ? 'tag do _INDEX' : '—'
  const fatos: [string, string][] = [
    ['Andamento', s.andamento_pct == null ? '—' : ((s.andamento_fonte === '_INDEX' ? '~' : '') + s.andamento_pct + '% · ' + s.andamento_fonte)],
    ['Critérios', c.total ? c.feitos + ' de ' + c.total + (c.base === 'secoes' ? ' (seções de critérios/fases)' : ' (arquivo todo)') : '—'],
    ['Caixas no arquivo', cb.total ? cb.feitos + ' de ' + cb.total : 'nenhuma'],
    ['Status declarado em', fonteSt + (s.status_bruto ? ' · "' + cleanMd(s.status_bruto) + '"' : '')],
    ['Criada em', br(s.criada_em) + (s.criada_aproximada ? ' (aprox.)' : '') + ' · ' + (s.criada_fonte || '—')],
    ['Última mudança da spec', br(s.ultima_mudanca)],
    ['Última atividade', br(s.ultima_atividade) + (s.ultima_atividade_fonte ? ' · ' + (s.ultima_atividade_fonte === 'spec' ? 'na spec' : s.ultima_atividade_fonte) : '')],
    ['Dias parada', s.dias_parada == null ? '—' : s.dias_parada + (s.parada ? ' — acima de ' + regras.parada_dias :
      (!s.conta_parada && !s.arquivada ? ' (' + stm(s.status).l.toLowerCase() + ': não conta como parada)' : ''))],
  ]
  const L = laneSegs(s)
  const temAcoes = !!obsHref(s.arquivo) || !!verNoGrafo
  return <>
    <h2 id="dr-title">{shortTitle(s.titulo)}</h2>
    <div className="slug">{s.arquivo}</div>
    {temAcoes ? <div className="acts"><LinkObsidian rel={s.arquivo} nome="a spec" comTexto />
      {verNoGrafo ? <button type="button" className="btn" onClick={verNoGrafo}>Ver no grafo</button> : null}</div> : null}
    {s.renomeada_de && s.renomeada_de.length
      ? <div className="slug">{'Renomeada — antes: ' + s.renomeada_de.join(', ') + ' (histórico e ligações somados)'}</div> : null}
    {/* arquivada: a linha "Status" do corpo é a de antes do arquivamento; rotular para não parecer o status atual */}
    <div className="stline"><Selo k={s.status} />
      {s.status_texto ? <span className="stx">{s.arquivada ? 'Status no corpo, antes do arquivamento: ' : null}{cleanMd(s.status_texto)}</span> : null}</div>
    {s.index ? <div className="tagline"><b>Tag no _INDEX: </b>{'[' + s.index.tag + ']'}</div> : null}
    <div className="facts">{fatos.map(f => <div key={f[0]}><span>{f[0]}</span>{f[1]}</div>)}</div>
    {c.base === 'secoes' && c.secoes && c.secoes.length
      ? <div className="seq">{'Seções contadas como critérios: ' + c.secoes.map(x => '"' + cleanMd(x.titulo) + '" (' + x.feitos + '/' + x.total + ')').join(' · ')}</div> : null}
    {s.arquivada ? <div className="arch">
      <div><b>Arquivada em: </b>{br(s.arquivado_em)}</div>
      {s.motivo ? <div><b>Motivo: </b>{cleanMd(s.motivo)}</div> : <div className="dim">Sem motivo registrado no frontmatter.</div>}
      {s.substituido_por ? <div><b>Substituída por: </b>{cleanMd(s.substituido_por)}</div> : null}
    </div> : null}
    <h3>Linha do tempo de status</h3>
    <AreaDoGrafico id="dr-lane" minimo={260}>{W => <RaiaDaSpec largura={W} s={s} />}</AreaDoGrafico>
    <div className="seq">{segSeq(L, s)}</div>
    <h3>Andamento no tempo: caixas marcadas × total</h3>
    {s.criterios.base === 'secoes' ? <Seg rotulo="Contar" opcoes={[{ v: 'arquivo' as const, l: 'Todas as caixas' }, { v: 'secoes' as const, l: 'Só critérios de aceite/fases' }]}
      valor={base} aoEscolher={setBase} /> : null}
    <AreaDoGrafico id="dr-burn" minimo={260}>{W => <Caixas largura={W} s={s} base={s.criterios.base === 'secoes' ? base : 'arquivo'} />}</AreaDoGrafico>
    <h3>{'ADRs ligados (' + s.adrs.length + ')'}</h3>
    {!s.adrs.length ? <p className="empty">Nenhum ADR cita esta spec, e ela não cita ADRs.</p> : (
      <ul className="mini">{s.adrs.map(l => {
        const a = ADR.get(l.id); if (!a) return null
        const via = l.via === 'spec' ? 'citado pela spec' : l.via === 'adr' ? 'cita a spec' : 'cita a spec e é citado por ela'
        const amplo = l.via === 'adr' && a.ampla ? ' · cita ' + a.specs.length + ' specs: não conta como atividade' : ''
        return <li key={l.id}><span className="d">{br(a.data) + (a.data_aproximada ? ' ≈' : '')}</span>
          <span>{a.titulo} <LinkObsidian rel={'02_Memory/' + a.arquivo} nome={a.id} /><span className="via">{via + ' · ' + a.status +
            (a.arquivado && a.status !== 'arquivado' ? ' (arquivado)' : '') + (a.modulo ? ' · ' + a.modulo : '') + amplo}</span></span></li>
      })}</ul>
    )}
    <h3>{'Notas ligadas (' + s.notas.length + ')'}</h3>
    {!s.notas.length ? <p className="empty">Nenhuma nota de sessão ou anotação cita esta spec.</p> : (
      <ul className="mini">{s.notas.map(id => {
        const n = NOTA.get(id); if (!n) return null
        return <li key={id}><span className="d">{br(n.data)}</span>
          <span>{n.titulo} <LinkObsidian rel={notaRel(n)} nome={n.titulo} /><span className="via">{(n.tipo === 'sessao' ? 'nota de sessão' : 'anotação') +
            (n.consolidada ? ' · consolidada' : n.tipo === 'sessao' ? ' · no inbox' : '') +
            (n.pendencias ? ' · marcador de pendências, não conta como atividade' : '') +
            (n.ampla ? ' · cita ' + n.specs.length + ' specs: referência ampla, não conta como atividade' : '')}</span></span></li>
      })}</ul>
    )}
  </>
}

/** a raia da spec na largura da gaveta, com as datas embaixo e a legenda dos status que aparecem nela */
function RaiaDaSpec({ largura: W, s }: { largura: number; s: Spec }) {
  useLayoutEffect(() => { hideTip() }, [s, W])
  const L = laneSegs(s), H = 50
  const x = scaleUtc().domain([pd(L.ini), pd(L.endX)]).range([1, W - 1])
  const nT = Math.max(2, Math.min(6, Math.floor(W / 90)))
  const vistos = [...new Set(L.segs.map(g => g.st))]
  return <>
    <svg width={W} height={H} role="img" aria-label="Linha do tempo de status da spec">
      <TrechosDaRaia titulo={s.titulo} x={x} y={4} altura={22} segs={L.segs} />
      {x.ticks(nT).map(t => {
        const xx = x(t), anchor = xx < 18 ? 'start' : xx > W - 18 ? 'end' : 'middle'
        return [<line key={'l' + xx} x1={xx} x2={xx} y1={28} y2={32} style={{ stroke: 'var(--axis)', strokeWidth: 1 }} />,
          <text key={'t' + xx} x={xx} y={45} textAnchor={anchor} className="tick">{brc(ds(t))}</text>]
      })}
    </svg>
    <div className="legend">{ST_LEGEND.filter(k => vistos.includes(k)).map(k => <span key={k}><Amostra k={k} classe="sw" />{stm(k).l}</span>)}</div>
  </>
}

/** caixas marcadas × total em degraus, da criação até hoje; mira vertical com a dica do ponto mais perto */
function Caixas({ largura: W, s, base }: { largura: number; s: Spec; base: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const sai = useCallback(() => setSel(null), [])   // estável: ver Barras
  useLayoutEffect(() => { hideTip(); setSel(null) }, [s, base, W])
  const pts = critSeries(s, base)
  if (!pts.some(p => p.t > 0)) return <p className="empty">Esta spec não tem caixas de critério ("- [ ]" / "- [x]") em nenhuma versão do histórico.</p>
  const H = 200, m = { t: 12, r: 96, b: 26, l: 34 }
  let ini = s.criada_em && s.criada_em < pts[0].d ? s.criada_em : pts[0].d
  if (ini >= HOJE) ini = ds(addD(pd(HOJE), -1))
  const x = scaleUtc().domain([pd(ini), pd(HOJE)]).range([m.l, W - m.r])
  const maxT = max(pts, p => p.t) || 1
  const y = scaleLinear().domain([0, maxT]).nice().range([H - m.b, m.t])
  const yt = y.ticks(Math.min(5, y.domain()[1])).filter(Number.isInteger)
  const xt = x.ticks(Math.max(2, Math.min(6, Math.floor((W - m.l - m.r) / 80))))
  const P = pts.map(p => ({ d: p.d, x: x(pd(p.d)), f: p.f, t: p.t }))
  const lastP = P[P.length - 1]
  const ext = P.concat([{ d: HOJE, x: x(pd(HOJE)), f: lastP.f, t: lastP.t }])
  type Pt = typeof ext[number]
  const preenche = area<Pt>().x(p => p.x).y0(y(0)).y1(p => y(p.f)).curve(curveStepAfter)
  const traco = (k: 'f' | 't') => line<Pt>().x(p => p.x).y(p => y(p[k])).curve(curveStepAfter)
  const xe = x(pd(HOJE))
  let yT = y(lastP.t), yF = y(lastP.f)
  const rotulo = (yy: number, nome: string, v: number) =>
    <text key={nome} className="endlabel" x={xe + 9} y={yy} dy="0.32em"><tspan className="v">{nfmt(v)}</tspan><tspan>{' ' + nome}</tspan></text>
  let rotulos: ReactNode
  if (lastP.f === lastP.t) rotulos = rotulo(yT, 'de ' + nfmt(lastP.t), lastP.f)
  else {
    if (yF - yT < 14) { const mid = (yF + yT) / 2; yT = mid - 7; yF = mid + 7 }
    rotulos = [rotulo(yT, 'total', lastP.t), rotulo(yF, 'feitos', lastP.f)]
  }
  const mira = (ev: PointerEvent<SVGRectElement>) => {
    const [px] = pointer(ev.nativeEvent, ev.currentTarget)
    let best = 0; P.forEach((p, i) => { if (Math.abs(p.x - px) < Math.abs(P[best].x - px)) best = i })
    setSel(best)
    const b = P[best]
    showTip(ev.nativeEvent, br(b.d) + (b.d === HOJE ? ' (hoje)' : ''), [
      { c: 'var(--accent)', v: b.f, l: 'feitos' }, { c: 'var(--muted)', v: b.t, l: 'total' },
      { l: b.t ? Math.round(100 * b.f / b.t) + '% concluído' : '' }], null, sai)
  }
  const cx = sel != null && P[sel] ? P[sel].x : undefined
  return <>
    <div className="legend">
      <span><span className="lkey" style={{ background: 'var(--accent)' }} />Feitos</span>
      <span><span className="lkey" style={{ background: 'var(--muted)' }} />Total</span>
      <span className="dim">{base === 'secoes' ? '(só as seções de critérios de aceite/fases)' : '(todas as caixas do arquivo: fases, tarefas e critérios)'}</span>
    </div>
    <svg width={W} height={H} role="img" aria-label="Critérios feitos e total ao longo do tempo">
      <g>{yt.map(t => <line key={t} x1={m.l} x2={W - m.r} y1={Math.round(y(t)) + .5} y2={Math.round(y(t)) + .5}
        style={{ stroke: t === 0 ? 'var(--axis)' : 'var(--grid)', strokeWidth: 1 }} />)}</g>
      <g>{yt.map(t => <text key={t} className="tick" x={m.l - 7} y={y(t)} dy="0.32em" textAnchor="end">{nfmt(t)}</text>)}</g>
      <g>{xt.map(t => <text key={+t} className="tick" x={x(t)} y={H - m.b + 17} textAnchor="middle">{brc(ds(t))}</text>)}</g>
      <path d={preenche(ext) || undefined} style={{ fill: 'var(--accent)', opacity: 0.10 }} />
      <path d={traco('t')(ext) || undefined} style={{ fill: 'none', stroke: 'var(--muted)', strokeWidth: 2, strokeLinejoin: 'round' }} />
      <path d={traco('f')(ext) || undefined} style={{ fill: 'none', stroke: 'var(--accent)', strokeWidth: 2, strokeLinejoin: 'round' }} />
      {(['t', 'f'] as const).map(k => <circle key={k} cx={xe} cy={y(lastP[k])} r={4}
        style={{ fill: k === 't' ? 'var(--muted)' : 'var(--accent)', stroke: 'var(--surface)', strokeWidth: 2 }} />)}
      {rotulos}
      <line x1={cx} x2={cx} y1={m.t} y2={H - m.b} style={{ stroke: 'var(--axis)', strokeWidth: 1, opacity: sel != null ? 1 : 0 }} />
      <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} style={{ fill: 'transparent' }}
        onPointerDown={mira} onPointerMove={mira} onPointerLeave={ev => leaveTip(ev.nativeEvent)} />
    </svg>
  </>
}

/* ── gaveta "Método": como as leituras do grafo são calculadas ── */
export interface DadosDoMetodo {
  /** quando o grafo foi gerado ("dd/mm hh:mm") */
  quando: string
  /** comunidades com 2 ou mais docs e as 5 maiores ("nome (n)") */
  comunidades: number; maiores: string
  /** a ponte mais forte */
  ponte: { nome: string; pc: number; comunidades: number } | null
}
/** abre o Método; secao ('comunidades', 'pontes', 'centralidade') rola até a seção */
export function abrirMetodo(dados: DadosDoMetodo, secao: string | null, quem: HTMLElement | null): void {
  const dr = abre(<Moldura classe="metodo" rotulo="mt-title"><Metodo d={dados} /></Moldura>, null, quem, false)
  const alvo = secao ? dr.querySelector('#m-' + secao) : null
  if (alvo) alvo.scrollIntoView({ block: 'start' })
}

function Metodo({ d }: { d: DadosDoMetodo }) {
  return <>
    <h2 id="mt-title">Método: comunidades, pontes e centralidade</h2>
    <p>{'Estas leituras saem só da estrutura de ligações do vault. Os números em destaque são deste vault, no grafo de ' + d.quando + '.'}</p>
    <h3 id="m-comunidades">Comunidade</h3>
    <p>Comunidade é um grupo de docs que se ligam muito entre si e pouco com o resto do vault. Ninguém define os grupos: o algoritmo descobre olhando só as ligações.</p>
    {d.comunidades ? <p className="dado">{'Neste vault: ' + plural(d.comunidades, 'comunidade', 'comunidades') + ' com 2 ou mais docs. As maiores: ' + d.maiores + '.'}</p> : null}
    <h4>Como é calculada</h4>
    <ul>
      <li>O grafo considera todas as ligações entre docs, sem direção: wikilinks, links markdown e também as citações (ADR-NNN no texto, caminhos entre crases), mesmo com o interruptor Citações desligado no mapa.</li>
      <li>O algoritmo de Louvain testa divisões do vault em grupos e fica com a que concentra mais ligações dentro dos grupos do que se esperaria por acaso (a modularidade).</li>
      <li>Pasta, projeto, tipo de doc e texto não entram. Dois docs caem juntos porque citam e são citados pelos mesmos vizinhos.</li>
      <li>A divisão é reprodutível: semente fixa e grafo em ordem canônica. O mesmo vault dá sempre as mesmas comunidades, com a mesma numeração.</li>
    </ul>
    <h4>Como ler no painel</h4>
    <ul>
      <li>Nome: cada comunidade leva o nome do seu doc mais central (maior PageRank).</li>
      <li>Cor: em "Cor por: Comunidade", as 8 maiores ganham as cores da paleta e as demais ficam em cinza neutro, porque não há uma 9ª cor que se distinga bem.</li>
      <li>Clique numa comunidade da lista para ver só ela no mapa; "Mapa inteiro" volta.</li>
      <li>No painel do doc, o selo "comunidade" diz em qual ela caiu; clicar nele mostra só a comunidade.</li>
    </ul>
    <h4>Para que serve</h4>
    <ul>
      <li>Ver os assuntos reais do vault, que podem não coincidir com as pastas.</li>
      <li>Achar doc fora do lugar: um ADR de um assunto que caiu na comunidade de outro trata dos dois, ou foi linkado de um jeito estranho.</li>
    </ul>
    <h4>Limites</h4>
    <ul>
      <li>Só vê ligações, não significado: docs do mesmo tema que não se linkam podem ficar em comunidades diferentes.</li>
      <li>Docs genéricos que ligam tudo (_INDEX, CLAUDE.md) atraem vizinhos de assuntos variados.</li>
      <li>Muda com o vault: links novos podem mover docs de grupo, e a cor das 8 maiores muda se a ordem de tamanho mudar.</li>
      <li>Doc sem ligação não forma comunidade: fica no anel dos órfãos.</li>
    </ul>
    <h3 id="m-pontes">Ponte</h3>
    <p>Ponte é o doc cujas ligações se espalham por várias comunidades: ele costura assuntos.</p>
    {d.ponte ? <p className="dado">{'Neste vault, a ponte mais forte: ' + d.ponte.nome + ' (coeficiente ' + String(d.ponte.pc).replace('.', ',') +
      ', vizinhos em ' + plural(d.ponte.comunidades, 'comunidade', 'comunidades') + ').'}</p> : null}
    <h4>Como é calculada</h4>
    <ul>
      <li>Coeficiente de participação de cada doc: 1 − Σ (ligações do doc com a comunidade c ÷ total de ligações do doc)². Vai de 0 (todas as ligações dentro da própria comunidade) a perto de 1 (espalhadas por muitas).</li>
      <li>A lista Pontes traz os docs com 8 ou mais ligações e maior coeficiente. O número ao lado de cada um é quantas comunidades diferentes os vizinhos têm.</li>
      <li>O selo "ponte" no painel do doc aparece com coeficiente de 0,6 ou mais e 8 ou mais ligações.</li>
    </ul>
    <h4>Para que serve</h4>
    <ul>
      <li>São bons candidatos a índice ou hub. Se um deles some ou fica desatualizado, os assuntos perdem a conexão entre si.</li>
    </ul>
    <h3 id="m-centralidade">Centralidade (PageRank)</h3>
    <ul>
      <li>Mede o quanto um doc é apontado por docs que também são apontados. Dá o nome de cada comunidade, a ordem da busca e os rótulos "Principais".</li>
      <li>Calculado pelo networkx (fator de amortecimento 0,85) sobre as ligações com direção.</li>
    </ul>
  </>
}
