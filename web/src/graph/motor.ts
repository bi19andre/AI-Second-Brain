// Motor do mapa: guarda o modelo da tela e o recorte aplicado, roda a simulação (d3-force) e trata zoom, arraste e
// ponteiro no canvas. Estado em binding vivo de ES (quem importa lê o valor atual); o que o universo e os painéis
// ainda trocam passa pelos setters. Desenhar, achar o nó sob o ponteiro, enquadrar e o giro são do universo 3D
// (universo.ts, que se registra ao ser importado: registrarUniverso); soltar para isolar, dica, seleção e fixar são
// da tela (registrarMotor).
import { drag, type D3DragEvent } from 'd3-drag'
import { forceLink, forceManyBody, forceSimulation, forceX, forceY, type ForceLink, type ForceManyBody, type ForceX, type ForceY, type Simulation } from 'd3-force'
import { forceRadial } from 'd3-force'
import { pointer, select } from 'd3-selection'
import 'd3-transition'
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomBehavior, type ZoomTransform } from 'd3-zoom'
import { GR } from '../data/grafo'
import { fmtPr, nfmt } from '../lib/texto'
import { hideTip, leaveTip, showTip, tipEDe } from '../ui/tooltip'
import { GF, REP_K, gEmCamadas, gEmProjetos, gPlano } from './config'
import { PJ_OFF, projetosDoModelo } from './cores'
import { PIN, pinAplicar, pinSave } from './fixados'
import { gCentroStr, gForcaCirculos, gForcaProjetos, gParedeCamadas, linkStr } from './forcas'
import { gCamadasCalc, gCirculosCalc, gCompute, kindL, montarModelo, type Anel, type Circulo, type LigacaoG, type Modelo, type NoG } from './modelo'

/** tela de toque sem mouse: um dedo rola a página, dois movem/dão zoom no mapa (mesma media query do CSS) */
export const GTOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches

export type Simulacao = Simulation<NoG, LigacaoG>
type Ponteiro = MouseEvent | TouchEvent | PointerEvent

export interface GanchosDoUniverso {
  /** pede o próximo quadro */
  desenhar(): void
  /** nó sob o ponteiro (na tela girada) */
  escolher(ev: Ponteiro): NoG | null
  /** enquadra o recorte */
  enquadrar(): void
  /** giro atual (rad): o arraste volta ao plano da física desfazendo-o */
  giro(): number
  /** modelo novo montado (profundidade de cada doc) */
  aoMontar(): void
}

export interface GanchosDoMotor {
  /** a aba do mapa está à vista (fora dela a simulação só acumula o "aquecimento") */
  abaAberta(): boolean
  /** recorte aplicado: redesenhar painéis (contagem, legenda, tabela, isolamento, fixados, cores dos círculos) */
  aoRecortar(): void
  selecionar(id: string | null): void
  fixar(n: NoG): void
  /** dica "dois dedos para mover o mapa" (toque) */
  dica(): void
  /** quadrado do canto para soltar e isolar: '' some, 'on' aparece, 'ativo' = arrastando */
  alvoDeSoltar(st: '' | 'on' | 'ativo'): void
  /** o ponteiro está sobre o quadrado? (acende) */
  sobreOAlvo(ev: Ponteiro): boolean
  isolar(id: string): void
}

let ganchos: GanchosDoMotor
let universo: GanchosDoUniverso
export function registrarMotor(g: GanchosDoMotor): void { ganchos = g }
export function registrarUniverso(u: GanchosDoUniverso): void { universo = u }
/** a aba do mapa está à vista (o universo só anima com ela aberta) */
export function abaDoMapaAberta(): boolean { return !!ganchos && ganchos.abaAberta() }

export let G: Modelo | null = null
export let gSim: Simulacao | null = null
export let gZoom: ZoomBehavior<HTMLCanvasElement, unknown> | null = null
export let gCv: HTMLCanvasElement | null = null
export let gCtx: CanvasRenderingContext2D | null = null
let wrap: HTMLElement | null = null
export let gW = 0, gH = 0, gDpr = 1
export let gTf: ZoomTransform | null = null
export let gHover: NoG | null = null
export let gSel: string | null = null
/** enquadrar quando a simulação assentar (até o usuário mexer no zoom) */
export let gAutoFit = true
/** aquecimento pendente enquanto a aba está fechada */
let gRun = 0
export let gVis: boolean[] = [], gBase: boolean[] = [], gVN: NoG[] = [], gVL: LigacaoG[] = []
/** seleção apaga o que não é vizinho — até o recorte mudar (aí vira só o anel) */
export let gSelDim = true
/** recorte ativo com vizinhos: os vizinhos (fora de gBase) saem esmaecidos */
export let gRec = false
/** nó sendo arrastado: o ponto anterior (px de tela) e os relacionados que vão junto */
export let gDrag: { n: NoG; last: [number, number]; viz: NoG[] } | null = null
/** pilha de isolamentos (nó solto no quadrado do canto): o topo manda; "Voltar" desempilha */
export const ISO: string[] = []
export let CAM: Anel[] = []
export let PJC = new Map<string, Circulo>()

export function setHover(n: NoG | null): void { gHover = n }
export function setAutoFit(v: boolean): void { gAutoFit = v }
/** marca a seleção (some se o doc não existe); a seleção volta a apagar o resto do mapa */
export function selecionarNo(id: string | null): NoG | null {
  gSel = id && G && G.byId.has(id) ? id : null
  gSelDim = true
  return gSel ? G!.byId.get(gSel)! : null
}
/** tamanho da área do mapa antes de o canvas existir (o motor monta num contêiner oculto) e o zoom inicial */
export function tamanhoInicial(w: number, h: number): void {
  gW = w; gH = h; gDpr = window.devicePixelRatio || 1
  if (!gTf) gTf = zoomIdentity.translate(gW / 2, gH / 2).scale(0.35)
}

export function gBuild(): void {
  if (!GR) { G = null; return }
  G = montarModelo(GR as Parameters<typeof montarModelo>[0], G ? G.byId : null)
  projetosDoModelo(G)   // projetos podem ter mudado: refaz as cores padrão
  universo.aoMontar()
  gHover = null
  if (gSel && !G.byId.has(gSel)) gSel = null
  pinAplicar(G)
}

/* fit = o recorte mudou (filtro, busca, métrica): enquadra de novo e a seleção deixa de apagar o resto do mapa
   (fica só o anel) — senão o resultado do filtro some sob o foco antigo */
export function gApply(alpha: number, fit?: boolean): void {
  if (!G || !GR) return
  const r = gCompute(G, GR.metricas, ISO, PJ_OFF); gVis = r.vis; gBase = r.base; gRec = r.recorte && GF.viz
  gVN = G.nodes.filter(n => gVis[n.i])
  gVL = G.links.filter(l => gVis[l.source.i] && gVis[l.target.i] && (GF.cit || l.ex))   // citação só com o interruptor
  /* sem ligação VISÍVEL = órfão → anel em volta do núcleo (como no Obsidian), fora da física; nas vistas planas não
     há anel de órfãos: cada doc fica no anel da sua camada ou no círculo do seu projeto */
  const lk = new Uint8Array(G.nodes.length), plano = gPlano()
  for (const l of gVL) { lk[l.source.i] = 1; lk[l.target.i] = 1 }
  G.nodes.forEach(n => { n.orf = !plano && !!gVis[n.i] && !lk[n.i] })
  if (gEmCamadas()) CAM = gCamadasCalc(gVN)
  if (gEmProjetos()) PJC = gCirculosCalc(gVN, PJC)
  for (const n of G.nodes) n.vd = 0                  // ligações visíveis por nó (força de cada ligação: linkStr)
  for (const l of gVL) { l.source.vd!++; l.target.vd!++ }
  if (fit) gSelDim = false
  if (gSim) {
    gSim.nodes(gVN.filter(n => !n.orf)); (gSim.force('link') as ForceLink<NoG, LigacaoG>).links(gVL)
    if (fit) gAutoFit = true
    gKick(alpha)
  }
  ganchos.aoRecortar()
  universo.desenhar()
}

/** liga as forças da vista atual (o centro do Obsidian sai nas vistas planas: a força radial ou o círculo segura) */
export function forcasDaVista(): void {
  if (!gSim) return
  ;(gSim.force('x') as ForceX<NoG>).strength(gCentroStr()); (gSim.force('y') as ForceY<NoG>).strength(gCentroStr())
  const cam = gEmCamadas(), cir = gEmProjetos()
  gSim.force('cam', cam ? forceRadial<NoG>(n => n.camR || 0, 0, 0).strength(0.3) : null)
  /* repulsão de alcance curto nas vistas planas: a de alcance infinito soma a pressão do disco inteiro e empurra cada
     anel contra a borda de fora; na vista livre ela continua sem limite (o disco do Obsidian) */
  ;(gSim.force('charge') as ForceManyBody<NoG>).distanceMax(cam || cir ? 160 : Infinity)
  gSim.force('parede', cam ? gParedeCamadas(() => CAM) : null)
  gSim.force('circ', cir ? gForcaCirculos(() => PJC) : null)   // por último: a parede corta o passo depois das outras forças
}

export function gKick(alpha: number): void {
  if (!gSim || !(alpha > 0)) return
  if (ganchos.abaAberta()) gSim.alpha(Math.max(gSim.alpha(), alpha || 0.1)).restart()
  else gRun = Math.max(gRun, alpha || 0.1)
}
export function gPause(): void {
  if (gSim) { if (gSim.alpha() > gSim.alphaMin()) gRun = Math.max(gRun, gSim.alpha()); gSim.stop() }
  hideGHover()
}
export function gResume(): void {
  if (!wrap) return
  gSize()
  if (gSim && gRun > 0) { gSim.alpha(Math.max(gSim.alpha(), gRun)).restart(); gRun = 0 }
  universo.desenhar()
}
export function hideGHover(): void { if (gHover) gHover = null; if (tipEDe(gCv)) hideTip() }

export function gSize(): void {
  if (!wrap || !gCv) return
  const r = wrap.getBoundingClientRect()
  if (r.width < 10 || r.height < 10) return      // aba escondida: mantém o tamanho anterior
  gDpr = window.devicePixelRatio || 1
  gW = r.width; gH = r.height
  gCv.width = Math.round(gW * gDpr); gCv.height = Math.round(gH * gDpr)
  if (!gTf) gTf = zoomIdentity.translate(gW / 2, gH / 2).scale(0.35)
}

export function gTipFor(ev: PointerEvent, n: NoG): void {
  showTip(ev, n.lab, [
    { v: kindL(n), l: '· área ' + n.area + (n.working ? ' · em construção' : '') + (n.arquivado ? ' · arquivado' : '') },
    { v: n.grau_in, l: 'citado por (in)' },
    { v: n.grau_out, l: 'aponta para (out)' },
    { v: fmtPr(n.pagerank), l: 'PageRank · #' + nfmt(G!.prRank.get(n.id)!) + ' de ' + nfmt(G!.nodes.length) },
  ])
}

export function gZoomBy(f: number): void { if (gZoom && gCv) select(gCv).transition().duration(RM ? 0 : 200).call(gZoom.scaleBy, f) }

/* arrastar: o nó segue o ponteiro e os relacionados vão junto (deslocamento igual); no universo o ponteiro anda
   na tela girada, então o deslocamento volta ao plano da física desfazendo o giro e a perspectiva do nó */
type Arraste = D3DragEvent<HTMLCanvasElement, unknown, NoG>
function gDragStart(ev: Arraste): void {
  const n = ev.subject
  gCv!.classList.add('drag'); hideTip()
  const viz = new Set<NoG>()
  if (!n.orf) for (const l of gVL) {
    const o = l.source === n ? l.target : l.target === n ? l.source : null
    if (o && !o.orf && !PIN.has(o.id)) viz.add(o)
  }
  gDrag = { n, last: pointer(ev.sourceEvent, gCv), viz: [...viz] }
  gHover = n
  if (!n.orf) { n.fx = n.x; n.fy = n.y }
  if (!ev.active) gSim!.alphaTarget(0.25).restart()
  ganchos.alvoDeSoltar('ativo')
}
function gDragMove(ev: Arraste): void {
  const d = gDrag
  if (!d) return
  const m = pointer(ev.sourceEvent, gCv)
  let dx = (m[0] - d.last[0]) / gTf!.k, dy = (m[1] - d.last[1]) / gTf!.k
  d.last = m
  const th = universo.giro() || 0, c = Math.cos(th), s = Math.sin(th), f = d.n.sf || 1
  const wx = (dx * c + dy * s) / f, wy = (-dx * s + dy * c) / f
  dx = wx; dy = wy
  if (!d.n.orf) {
    d.n.fx! += dx; d.n.fy! += dy
    for (const o of d.viz) { o.x! += dx; o.y! += dy }
  }
  ganchos.sobreOAlvo(ev.sourceEvent)
  universo.desenhar()
}
function gDragEnd(ev: Arraste): void {
  const d = gDrag
  gDrag = null
  gCv!.classList.remove('drag')
  if (!ev.active) gSim!.alphaTarget(0)
  if (!d) return
  if (PIN.has(d.n.id) && !d.n.orf) { PIN.set(d.n.id, [d.n.fx!, d.n.fy!]); pinSave() }   // fixado: fica onde foi solto
  else { d.n.fx = null; d.n.fy = null }
  const alvo = ganchos.sobreOAlvo(ev.sourceEvent)
  ganchos.alvoDeSoltar('')
  if (alvo) ganchos.isolar(d.n.id)
}

/** liga o canvas: simulação, zoom, arraste e ponteiro. `area` = o contêiner que dá o tamanho do mapa */
export function iniciarCanvas(canvas: HTMLCanvasElement, area: HTMLElement): void {
  gCv = canvas; wrap = area; gCtx = gCv.getContext('2d')
  gSize()
  gSim = forceSimulation<NoG, LigacaoG>([])
    .force('link', forceLink<NoG, LigacaoG>([]).distance(GF.ld).strength(linkStr))
    .force('charge', forceManyBody<NoG>().strength(-GF.rep * REP_K).theta(0.9))   // sem alcance máximo: o grupo grande abre em disco, como no Obsidian
    .force('x', forceX<NoG>(0).strength(gCentroStr())).force('y', forceY<NoG>(0).strength(gCentroStr()))
    .force('projetos', gForcaProjetos())
    .velocityDecay(0.55).alphaDecay(0.028)
    .on('tick', () => universo.desenhar())
    .on('end', () => { if (gAutoFit) { gAutoFit = false; universo.enquadrar() } })
  forcasDaVista()
  gSim.stop()
  const cv = gCv
  gZoom = zoom<HTMLCanvasElement, unknown>().scaleExtent([0.05, 8])
    /* rolagem dá zoom no mapa. No toque (GTOUCH), um dedo é da página — o gesto do mapa só começa com dois dedos */
    .filter((ev: Ponteiro & { type: string; button?: number }) => ev.type === 'wheel' ? true
      : ev.type.slice(0, 5) === 'touch' ? (!GTOUCH || (ev as TouchEvent).touches.length >= 2)
      : (!ev.button && !universo.escolher(ev)))
    .on('zoom', (ev: D3ZoomEvent<HTMLCanvasElement, unknown>) => { gTf = ev.transform; if (ev.sourceEvent) gAutoFit = false; universo.desenhar() })
  const arraste = drag<HTMLCanvasElement, unknown, NoG>().container(cv)      /* o giro do universo para enquanto arrasta */
    .filter((ev: Ponteiro & { type: string; button?: number; ctrlKey?: boolean }) => ev.type.slice(0, 5) === 'touch' ? !GTOUCH : (!ev.ctrlKey && !ev.button))
    .subject((ev: { sourceEvent?: Ponteiro } & Ponteiro) => universo.escolher(ev.sourceEvent || ev) as NoG)
    .on('start', gDragStart).on('drag', gDragMove).on('end', gDragEnd)
  select(cv).call(arraste).call(gZoom).on('dblclick.zoom', null)
  /* o d3-drag grava touch-action:none inline; no toque a página precisa receber o gesto de um dedo */
  if (GTOUCH) cv.style.touchAction = 'pan-x pan-y'
  select(cv).call(gZoom.transform, gTf!)
  cv.addEventListener('pointermove', ev => {
    if (cv.classList.contains('drag')) return
    const n = universo.escolher(ev)
    if (n !== gHover) { gHover = n; cv.classList.toggle('hit', !!n); ganchos.alvoDeSoltar(n && !GTOUCH ? 'on' : ''); universo.desenhar() }
    if (n) gTipFor(ev, n); else if (tipEDe(cv)) hideTip()
  })
  cv.addEventListener('pointerleave', ev => {
    if (gDrag) return
    if (gHover) { gHover = null; cv.classList.remove('hit'); ganchos.alvoDeSoltar(''); universo.desenhar() }
    leaveTip(ev)
  })
  cv.addEventListener('click', ev => { const n = universo.escolher(ev); ganchos.selecionar(n ? n.id : null) })
  cv.addEventListener('dblclick', ev => { const n = universo.escolher(ev); if (n) ganchos.fixar(n) })   // duplo clique fixa/solta
  if (GTOUCH) cv.addEventListener('touchmove', ev => { if (ev.touches.length === 1) ganchos.dica() }, { passive: true })
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (ganchos.abaAberta()) { gSize(); universo.desenhar() } }).observe(area)
}
