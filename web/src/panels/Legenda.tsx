// Legenda lateral do universo: projetos (mostrar/ocultar e cor), chave dos símbolos, comunidades (cor por projeto
// ou comunidade, ver só uma) e pontes; e a seção Filtros do painel de configurações (anexos, ADRs que ninguém cita,
// citações). As seções abertas valem até recarregar. O que mexe no mapa chega por um objeto de ações (app/abaGrafo.ts).
import { useLayoutEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { GR } from '../data/grafo'
import { comNome } from '../graph/comunidades'
import { PC, PJ_OFF, comCor, pjCor, pjLista, pjNome } from '../graph/cores'
import { GF } from '../graph/config'
import { gIsOrphanAdr, type NoG } from '../graph/modelo'
import { G } from '../graph/motor'
import { nfmt } from '../lib/texto'
import { Icone, Seg } from './comum'
import { CorDoNo } from './PainelDoNo'

export interface AcoesDaLegenda {
  mostrarProjeto: (p: string, on: boolean) => void
  mostrarTodos: () => void
  trocarCor: (p: string, c: string) => void
  coresPadrao: () => void
  corPor: (v: 'projeto' | 'comunidade') => void
  isolarComunidade: (c: number) => void
  revelar: (n: NoG) => void
  abrirMetodo: (secao: string, el: HTMLElement) => void
  filtro: (k: 'anexos' | 'orfaos' | 'cit', on: boolean) => void
}

const ABERTAS = new Set<string>()
/* botão que some ao ser clicado ("Mostrar todos", "Cores padrão", "Mapa inteiro"): o foco vai para o 1º olho da
   legenda em vez de cair no body */
let someAoClicar: { el: HTMLElement; host: Element | null } | null = null
const sumira = (el: HTMLElement) => { someAoClicar = { el, host: el.closest('.lg') } }
function Secao({ id, titulo, cnt, acoes, children }: { id: string; titulo: string; cnt?: string | null; acoes?: ReactNode; children: ReactNode }) {
  const [aberta, setAberta] = useState(() => ABERTAS.has(id))
  const alterna = () => { const on = !aberta; if (on) ABERTAS.add(id); else ABERTAS.delete(id); setAberta(on) }
  const cid = 'lg-' + id
  return (
    <section className={'lgsec' + (aberta ? ' aberta' : '')} aria-label={titulo}>
      <div className="lghead"><h2><button type="button" className="lgtoggle" aria-expanded={aberta} aria-controls={cid} data-f={'s:' + id} onClick={alterna}>
        <Icone nome="chevron-down" />{titulo}{cnt != null ? <span className="cnt">{cnt}</span> : null}</button></h2>{acoes || null}</div>
      <div className="lgcorpo" id={cid} hidden={!aberta}>{children}</div>
    </section>
  )
}

/** linha com o olho (mostrar/ocultar); clicar no nome ou no número também alterna */
function LinhaComOlho({ f, on, nome, rotulo, n, title, olhoTitle, set, cor }:
  { f: string; on: boolean; nome: string; rotulo: string; n: number; title?: string; olhoTitle?: string; set: (on: boolean) => void; cor?: ReactNode }) {
  const clica = (e: MouseEvent<HTMLDivElement>) => { const t = e.target as Element; if (t === e.currentTarget || t.closest('.lgn, b')) set(!on) }
  return (
    <div className={'lgrow' + (on ? '' : ' off')} title={title} onClick={clica}>
      <button type="button" className="lgeye" data-f={f} aria-pressed={String(on) as 'true' | 'false'} aria-label={rotulo} title={olhoTitle}
        onClick={() => set(!on)}><Icone nome={on ? 'eye' : 'eye-off'} /></button>
      {cor || null}<span className="lgn">{nome}</span><b>{nfmt(n)}</b>
    </div>
  )
}

function ComoECalculado({ secao, a }: { secao: string; a: AcoesDaLegenda }) {
  return <button type="button" className="link" data-k={'metodo-' + secao} onClick={e => a.abrirMetodo(secao, e.currentTarget)}>Como é calculado</button>
}

export function Legenda({ acoes: a }: { acoes: AcoesDaLegenda }) {
  const [, redesenha] = useState(0)
  useLayoutEffect(() => {
    if (!someAoClicar || someAoClicar.el.isConnected) return
    const host = someAoClicar.host; someAoClicar = null
    const olho = host && host.querySelector<HTMLElement>('.lgeye')
    if (olho) olho.focus({ preventScroll: true })
  })
  if (!GR) return <p className="empty">A legenda aparece quando o grafo terminar de montar.</p>
  if (!G) return null
  const cp = new Map<string, number>()
  G.nodes.forEach(n => { if (n.projeto && (GF.orfaos || !gIsOrphanAdr(n)) && (GF.anexos || n.tipo !== 'anexo')) cp.set(n.projeto, (cp.get(n.projeto) || 0) + 1) })
  const pj = pjLista(), pOff = pj.filter(x => PJ_OFF.has(x.p)).length
  const M = GR.metricas
  return <>
    <Secao id="projetos" titulo="Projetos" cnt={nfmt(pj.length - pOff) + ' de ' + nfmt(pj.length)} acoes={
      <span className="lgacts">
        {pOff ? <button type="button" className="btn" data-f="p-todos" onClick={e => { sumira(e.currentTarget); a.mostrarTodos() }}>Mostrar todos</button> : null}
        {Object.keys(PC).length ? <button type="button" className="btn" data-f="c-padrao" title="Volta às cores padrão de todos os projetos"
          onClick={e => { sumira(e.currentTarget); a.coresPadrao() }}><Icone nome="rotate-ccw" />Cores padrão</button> : null}
      </span>}>
      {pj.map(x => {
        const on = !PJ_OFF.has(x.p), nome = pjNome(x.p)
        return <LinhaComOlho key={x.p} f={'p:' + x.p} on={on} nome={nome} rotulo={'Mostrar ' + nome + ' no mapa'} n={cp.get(x.p) || 0}
          olhoTitle={on ? 'Ocultar do mapa' : 'Mostrar no mapa'} set={v => a.mostrarProjeto(x.p, v)}
          cor={<input type="color" className="lgcor" value={pjCor(x.p)} data-f={'c:' + x.p} title="Trocar a cor" aria-label={'Cor de ' + nome}
            onChange={e => { a.trocarCor(x.p, e.target.value); redesenha(v => v + 1) }} />} />
      })}
      <div className="lgkey">
        <span><span className="sw round ringk" />em construção</span>
        <span><span className="sw round hollowk" />arquivado (estrela apagada)</span>
        <span title="Duplo clique numa estrela fixa ou solta a posição"><span className="sw round pink" />fixado (duplo clique)</span>
      </div>
    </Secao>
    {M.comunidades && M.comunidades.length ? (
      <Secao id="comunidades" titulo="Comunidades" cnt={nfmt(M.comunidades.length)} acoes={
        <span className="lgacts"><Seg rotulo="Cor por" opcoes={[{ v: 'projeto' as const, l: 'Projeto' }, { v: 'comunidade' as const, l: 'Comunidade' }]}
          valor={GF.cor as 'projeto' | 'comunidade'} aoEscolher={a.corPor} /></span>}>
        <p className="lgnota">Grupos que o grafo forma sozinho pelas ligações (Louvain). Clique numa para ver só ela. <ComoECalculado secao="comunidades" a={a} /></p>
        {M.comunidades.slice(0, 12).map(x => {
          const on = GF.com === x.id
          return <button key={x.id} type="button" className="lgrow lgcom" data-f={'k:' + x.id} aria-pressed={String(on) as 'true' | 'false'}
            title={on ? 'Volta ao mapa inteiro' : 'Mostrar só esta comunidade'} onClick={() => a.isolarComunidade(x.id)}>
            <span className="sw round" style={{ background: comCor(x.id) }} /><span className="lgn">{comNome(x.id)}</span><b>{nfmt(x.n)}</b></button>
        })}
        {GF.com != null ? <button type="button" className="btn lgvolta" data-f="k-todas" onClick={e => { sumira(e.currentTarget); a.isolarComunidade(GF.com!) }}><Icone nome="arrow-left" />Mapa inteiro</button> : null}
      </Secao>
    ) : null}
    {M.pontes && M.pontes.length ? (
      <Secao id="pontes" titulo="Pontes">
        <p className="lgnota">Docs cujas ligações se espalham por mais comunidades: costuram assuntos. <ComoECalculado secao="pontes" a={a} /></p>
        {M.pontes.slice(0, 8).map(x => {
          const n = G!.byId.get(x.id)
          if (!n) return null
          return <button key={x.id} type="button" className="lgrow lgcom" data-f={'b:' + x.id} title={n.id} onClick={() => a.revelar(n)}>
            <CorDoNo n={n} /><span className="lgn">{n.lab}</span><b title="comunidades diferentes entre os vizinhos">{nfmt(x.comunidades)}</b></button>
        })}
      </Secao>
    ) : null}
  </>
}

/** seção Filtros do painel de configurações: o que o Obsidian mostra e o mapa pode esconder (mesmo olho dos projetos) */
export function FiltrosDoMapa({ acoes: a }: { acoes: AcoesDaLegenda }) {
  const [, redesenha] = useState(0)
  if (!G) return null
  let nAnexo = 0, nOrf = 0, nCit = 0
  G.nodes.forEach(n => { if (PJ_OFF.has(n.projeto!)) return; if (n.tipo === 'anexo') nAnexo++; else if (gIsOrphanAdr(n)) nOrf++ })
  for (const l of G.links) if (!l.ex && !PJ_OFF.has(l.source.projeto!) && !PJ_OFF.has(l.target.projeto!)) nCit++
  const auto = !PC.__anexos
  return (
    <section className="gfsec" aria-label="Filtros"><h3>Filtros</h3>
      {nAnexo || GF.anexos ? <LinhaComOlho f="o:anexos" on={GF.anexos} nome="Anexos (imagens, PDFs)" rotulo="Mostrar anexos (imagens, pdfs) no mapa" n={nAnexo}
        title={'Imagens, PDFs, áudio e vídeo do vault (fora os "Arquivos excluídos" do Obsidian); o que ninguém cita fica solto'} set={v => a.filtro('anexos', v)}
        cor={<input type="color" className={'lgcor' + (auto ? ' auto' : '')} value={PC.__anexos || '#a0c93f'} data-f="c:__anexos"
          title={auto ? 'Anexos na cor do projeto (padrão) — clique para dar uma cor própria' : 'Trocar a cor dos anexos'} aria-label="Cor dos anexos"
          onChange={e => { a.trocarCor('__anexos', e.target.value); redesenha(v => v + 1) }} />} /> : null}
      <LinhaComOlho f="o:adrs" on={GF.orfaos} nome="ADRs que ninguém cita" rotulo="Mostrar adrs que ninguém cita no mapa" n={nOrf}
        title="ADR sem nenhum doc apontando para ele" set={v => a.filtro('orfaos', v)} />
      <LinhaComOlho f="o:cit" on={GF.cit} nome="Citações (ADR-NNN, caminhos em crase)" rotulo="Mostrar citações (adr-nnn, caminhos em crase) no mapa" n={nCit}
        title={'Ligações que o Obsidian não desenha: "ADR-1234" no texto, caminho entre crases e os índices de memória. Desligadas, o mapa fica como o do Obsidian'}
        set={v => a.filtro('cit', v)} />
    </section>
  )
}
