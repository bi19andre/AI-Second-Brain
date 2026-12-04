// Painel de detalhe do nó selecionado no mapa: tipo, área, selos (em construção, arquivado, comunidade, ponte),
// grau e PageRank, ações (Obsidian, andamento da spec, centralizar, fixar), o pacote de contexto (modo ao vivo) e
// as listas de quem cita e de quem é citado. Sem nó: as dicas de uso do mapa.
import { useState } from 'react'
import { LIVE } from '../data/boot'
import { GR, nodeSpecSlug } from '../data/grafo'
import { SPEC } from '../data/status'
import { comCor } from '../graph/cores'
import { comNome } from '../graph/comunidades'
import { GGROUPS } from '../graph/config'
import { PIN } from '../graph/fixados'
import { kindL, type NoG } from '../graph/modelo'
import { G, GTOUCH, gVis } from '../graph/motor'
import { cosCor } from '../graph/universo'
import { obsHref } from '../lib/obsidian'
import { copiarPacote, setTokensDoPacote, tokensDoPacote, urlDoPacote } from '../lib/pacote'
import { fmtPr, nfmt } from '../lib/texto'
import { Icone, LinkObsidian, Selecao } from './comum'

export interface AcoesDoNo {
  /** seleciona (null = nenhum); centralizar = veio de uma lista */
  selecionar: (id: string | null, centralizar?: boolean) => void
  isolarComunidade: (c: number) => void
  abrirMetodo: (secao: string, el: HTMLElement) => void
  abrirSpec: (slug: string, el: HTMLElement) => void
  centralizar: (n: NoG) => void
  fixar: (n: NoG) => void
  /** tira os filtros que escondem o nó e o seleciona */
  mostrarNoMapa: (n: NoG) => void
}

/** bolinha da cor do nó (no universo, a cor da estrela); arquivado = contorno */
export function CorDoNo({ n }: { n: NoG }) {
  const c = GR && GR.universo ? cosCor(n) : (GGROUPS.find(x => x.k === n.grp) || GGROUPS[3]).c
  return <span className={'sw round' + (n.arquivado ? ' hollowk' : '')} style={n.arquivado ? { borderColor: c } : { background: c }} />
}

const TOKENS = [2000, 4000, 8000, 16000, 32000].map(v => ({ v: String(v), l: 'até ' + nfmt(v / 1000) + ' mil tokens' }))

function Pacote({ n }: { n: NoG }) {
  const [tok, setTok] = useState(() => String(tokensDoPacote()))
  const [saida, setSaida] = useState('')
  const copia = () => copiarPacote(n.id, 1, { set textContent(v: string | null) { setSaida(v || '') } })
  return <>
    <div className="gp-sec">Pacote de contexto</div>
    <p className="caption">Este doc e os relacionados em markdown, com os caminhos, para colar num agente.</p>
    <div className="acts ctxacts">
      <Selecao rotulo="Limite de tokens do pacote" opcoes={TOKENS} valor={tok}
        aoMudar={v => { setTok(v); setTokensDoPacote(+v) }} />
      <button type="button" className="btn" onClick={copia}>Copiar</button>
      <a className="btn" href={urlDoPacote(n.id, 1)} target="_blank" rel="noopener" onClick={e => { e.currentTarget.href = urlDoPacote(n.id, 1) }}>Abrir</a>
    </div>
    <p className="caption ctxout" aria-live="polite">{saida}</p>
  </>
}

/** quem cita (ou é citado), do maior PageRank para o menor; 40 de cara e "Mostrar todos" */
function Vizinhos({ titulo, idxs, selecionar }: { titulo: string; idxs: number[]; selecionar: AcoesDoNo['selecionar'] }) {
  const [todos, setTodos] = useState(false)
  if (!idxs.length) return <>
    <div className="gp-sec">{titulo + ' (' + nfmt(idxs.length) + ')'}</div>
    <p className="empty" style={{ margin: 'var(--spacing-xs) 0' }}>nenhum</p>
  </>
  const ord = idxs.map(j => G!.nodes[j]).sort((a, b) => b.pagerank - a.pagerank)
  return <>
    <div className="gp-sec">{titulo + ' (' + nfmt(idxs.length) + ')'}</div>
    <ul className="nlist">{(todos ? ord : ord.slice(0, 40)).map(m => (
      <li key={m.id}><CorDoNo n={m} /><button type="button" className="link" title={m.id} onClick={() => selecionar(m.id, true)}>{m.lab}</button>
        <span className="m">{kindL(m)}</span></li>
    ))}</ul>
    {ord.length > 40 && !todos ? <button type="button" className="btn" style={{ marginTop: 'var(--spacing-sm)' }} onClick={() => setTodos(true)}>{'Mostrar todos (' + nfmt(ord.length) + ')'}</button> : null}
  </>
}

function Detalhe({ n, a }: { n: NoG; a: AcoesDoNo }) {
  const vis = !!gVis[n.i], fix = PIN.has(n.id), slug = nodeSpecSlug(n)
  const temSpec = !!slug && SPEC.has(slug)
  const temAcoes = !!obsHref(n.id) || temSpec || vis
  return <>
    <div className="gp-head"><h3>{n.lab}</h3>
      <button type="button" className="btn ic" aria-label="Fechar detalhe" onClick={() => a.selecionar(null)}><Icone nome="x" /></button></div>
    <div className="slug" style={{ marginTop: 'var(--spacing-2xs)' }}>{n.id}</div>
    <div className="stline">
      <span className="badge"><CorDoNo n={n} />{kindL(n)}</span>
      <span className="badge">{'área ' + n.area}</span>
      {n.working ? <span className="badge"><span className="sw round ringk" />em construção</span> : null}
      {n.arquivado ? <span className="badge">arquivado</span> : null}
      {n.com != null && n.com >= 0 ? <button type="button" className="badge" title="Mostrar só esta comunidade" onClick={() => a.isolarComunidade(n.com!)}>
        <span className="sw round" style={{ background: comCor(n.com) }} />{'comunidade ' + comNome(n.com)}</button> : null}
      {n.pc >= 0.6 && n.deg >= 8 ? <button type="button" className="badge" data-k="metodo-ponte-selo"
        title={'Coeficiente de participação ' + String(n.pc).replace('.', ',') + ': as ligações se espalham por várias comunidades. Clique para ver como é calculado'}
        onClick={e => a.abrirMetodo('pontes', e.currentTarget)}>ponte</button> : null}
    </div>
    <div className="facts">
      <div><span>Citado por (in)</span>{nfmt(n.grau_in)}</div>
      <div><span>Aponta para (out)</span>{nfmt(n.grau_out)}</div>
      <div><span>PageRank</span>{fmtPr(n.pagerank) + ' · #' + nfmt(G!.prRank.get(n.id)!) + ' de ' + nfmt(G!.nodes.length)}</div>
    </div>
    {temAcoes ? <div className="acts">
      <LinkObsidian rel={n.id} nome={n.lab} comTexto />
      {temSpec ? <button type="button" className="btn" onClick={e => a.abrirSpec(slug!, e.currentTarget)}>Ver andamento da spec</button> : null}
      {vis ? <button type="button" className="btn" onClick={() => a.centralizar(n)}>Centralizar</button> : null}
      {vis && !n.orf ? <button type="button" className="btn" aria-pressed={String(fix) as 'true' | 'false'}
        title={fix ? 'Devolve o nó à física' : 'Prende o nó onde está (também por duplo clique)'} onClick={() => a.fixar(n)}>{fix ? 'Soltar posição' : 'Fixar posição'}</button> : null}
    </div> : null}
    {LIVE && n.tipo !== 'anexo' ? <Pacote n={n} /> : null}
    {n.id.indexOf('memoria/') === 0 ? <p className="caption">{'Memória do agente (fora do vault): ' + ((GR && GR.memoria_dir) || '~/.claude/…/memory') + '.'}</p> : null}
    {!vis ? <div className="gp-out">Fora do recorte atual do mapa. <button type="button" className="btn" onClick={() => a.mostrarNoMapa(n)}>Mostrar no mapa</button></div> : null}
    <Vizinhos titulo="Citado por" idxs={G!.ins[n.i]} selecionar={a.selecionar} />
    <Vizinhos titulo="Aponta para" idxs={G!.outs[n.i]} selecionar={a.selecionar} />
  </>
}

export function PainelDoNo({ n, acoes }: { n: NoG | null; acoes: AcoesDoNo }) {
  if (n && G) return <Detalhe key={n.id} n={n} a={acoes} />
  return <>
    <h3>Detalhe</h3>
    <p className="empty">Clique num nó do mapa, ou num doc das listas, para ver caminho, grau e vizinhos.</p>
    <ul className="hints">{(GTOUCH ? [
      'Toque num nó para ver o detalhe e destacar os vizinhos.',
      'Um dedo rola a página; dois dedos movem o mapa e a pinça dá zoom.',
      '"+", "−" e "Enquadrar" também navegam; "Ver como tabela" lista os nós.',
    ] : [
      'Passe o mouse para destacar os vizinhos.',
      'Arraste um nó para movê-lo; arraste o fundo para navegar.',
      'Ctrl + rolagem (ou pinça) para zoom; "Enquadrar" mostra tudo.',
      'Enter na busca seleciona o doc mais central que casar.',
    ]).map(t => <li key={t}>{t}</li>)}</ul>
  </>
}
