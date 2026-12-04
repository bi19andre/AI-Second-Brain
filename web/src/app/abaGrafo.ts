// Aba Grafo (o universo, o vault inteiro): monta a lateral (título com a engrenagem, contagem, busca e legenda) e o
// mapa (canvas, ferramentas, configurações, isolamento, dica, alvo de soltar e o painel do nó), e é a cola entre o
// motor (graph/) e as ilhas (panels/): as ações que os painéis pedem e o que redesenhar quando o recorte muda.
// Sem o universo, mostra o grafo do projeto principal (data/grafo.ts).
import type { Grafo } from '../contract/schema'
import { LIVE } from '../data/boot'
import { GR, GR_EST, GR_MSG, setGrafo } from '../data/grafo'
import { comNome } from '../graph/comunidades'
import { GF, type Vista } from '../graph/config'
import { PC, PJ_OFF, pcCor, pcLimpar, pcPadrao, pcSaveSoon, pjSave } from '../graph/cores'
import { PIN, pinSave } from '../graph/fixados'
import { gIsOrphanAdr, type NoG } from '../graph/modelo'
import {
  G, GTOUCH, ISO, RM, forcasDaVista, gApply, gBuild, gKick, gResume, gSel, gSim, gSize, gVL, gVN, gVis, iniciarCanvas,
  selecionarNo, setAutoFit, tamanhoInicial,
} from '../graph/motor'
import { cosCenter, cosFit, cosRequest, definirHostDaPaleta, recentrar, temaMudou } from '../graph/universo'
import { br } from '../lib/datas'
import { prefSet } from '../lib/prefs'
import { nfmt, plural } from '../lib/texto'
import type { AcoesDasConfiguracoes } from '../panels/Configuracoes'
import { definirEngrenagem } from '../panels/engrenagem'
import type { AcoesDasFerramentas } from '../panels/Ferramentas'
import { abrirMetodo as abrirMetodoNaGaveta } from '../panels/Gaveta'
import { ilhaDaBusca, ilhaDaLegenda, ilhaDasConfiguracoes, ilhaDasFerramentas, ilhaDoIsolamento, ilhaDoNo } from '../panels/ilhas'
import type { AcoesDaLegenda } from '../panels/Legenda'
import type { AcoesDoNo } from '../panels/PainelDoNo'
import { criarAlvo, criarDica } from '../panels/sobreOMapa'
import { montarMenuDeTema } from '../panels/Tema'
import { h, sv } from '../ui/dom'
import { warnIcon } from '../ui/status'
import { TELA } from '../ui/tela'

/** o que a aba pede ao resto da página */
export interface Pagina {
  abaAtiva(): string
  abrirSpec(slug: string, el: HTMLElement | null): void
  /** mostra a aba Grafo (monta, põe o indicador ao vivo sobre o mapa e confere a engrenagem) */
  mostrarGrafo(): void
}
let pagina: Pagina
export function ligarAbaGrafo(p: Pagina): void { pagina = p }

interface Mapa {
  wrap: HTMLElement; canvas: HTMLCanvasElement; msg: HTMLElement; panel: HTMLElement
  force: HTMLElement; tools: HTMLElement; iso: HTMLElement
  dica: ReturnType<typeof criarDica>; alvo: ReturnType<typeof criarAlvo>
  cfgSet(open: boolean): void
  toolsRender(a: AcoesDasFerramentas): void
  cfgRender(a: AcoesDasConfiguracoes): void
  isoRender(n: NoG, aoVivo: boolean, voltar: () => void): void
  noRender(n: NoG | null, a: AcoesDoNo): void
}
interface Lateral { gear: HTMLButtonElement; sub: HTMLElement; leg: HTMLElement; map: HTMLElement; legRender?: (a: AcoesDaLegenda) => void }
let gUI: Mapa | null = null
let fUI: Lateral | null = null

export const hhmm = (iso: string | null | undefined) => iso ? br(iso.slice(0, 10)).slice(0, 5) + ' ' + iso.slice(11, 16) : '—'

/* ── seleção, fixados e isolamento ── */
/** seleciona (null = nenhum): painel de detalhe e foco no mapa; centralizar = veio de uma lista */
export function selecionar(id: string | null, centralizar = false): void {
  selecionarNo(id)
  painelDoNo()
  if (centralizar && gSel && G) {
    const n = G.byId.get(gSel)!
    if (gVis[n.i]) cosCenter(n)
  }
  cosRequest()
}
/* fixar/soltar: o anel dos órfãos fica fora da física, então órfão não fixa */
function fixar(n: NoG | null): void {
  if (!n || n.orf) return
  if (PIN.has(n.id)) { PIN.delete(n.id); n.fx = null; n.fy = null }
  else { PIN.set(n.id, [n.x!, n.y!]); n.fx = n.x; n.fy = n.y }
  pinSave(); configuracoes(); painelDoNo(); gKick(0.08); cosRequest()
}
function soltarTodos(): void {
  for (const id of PIN.keys()) { const n = G && G.byId.get(id); if (n) { n.fx = null; n.fy = null } }
  PIN.clear(); pinSave(); configuracoes(); painelDoNo(); gKick(0.2); cosRequest()
}
function isolamento(): void {
  if (!gUI) return
  const id = ISO[ISO.length - 1], n = id && G ? G.byId.get(id) : null
  gUI.iso.hidden = !n
  if (n) gUI.isoRender(n, LIVE, voltarDoIsolamento)
}
function isolar(id: string): void {
  if (ISO[ISO.length - 1] === id) return
  ISO.push(id)
  recentrar()     // recalcula o centro do universo já no próximo quadro
  gApply(0.5, true); selecionar(id)
  setTimeout(cosFit, RM ? 0 : 700)   // enquadra cedo; o fim da simulação enquadra de novo
}
function voltarDoIsolamento(): void {
  if (!ISO.length) return
  ISO.pop()
  recentrar()
  gApply(0.4, true)
  if (ISO.length) selecionar(ISO[ISO.length - 1])
  setTimeout(cosFit, RM ? 0 : 700)
}
function limparFiltros(): void {
  GF.q = ''; GF.tipo = ''; GF.area = ''; GF.conj = ''
  gApply(0.3, true)
}
/* leva o doc à tela: desfaz o que o esconde (isolamento, projeto oculto, ADR órfão, anexo, recorte), seleciona e
   centraliza; o centro espera um quadro, porque um nó que estava oculto ainda não tem posição na tela */
function revelar(n0: NoG): void {
  const n = (G && G.byId.get(n0.id)) || n0
  if (!gVis[n.i]) {
    if (ISO.length) ISO.length = 0
    if (n.projeto && PJ_OFF.has(n.projeto)) { PJ_OFF.delete(n.projeto); pjSave() }
    if (gIsOrphanAdr(n) && !GF.orfaos) { GF.orfaos = true; prefSet('vault-panel:adrs-orfaos', 1) }
    if (n.tipo === 'anexo' && !GF.anexos) { GF.anexos = true; prefSet('vault-panel:anexos', 1) }
    if (GF.q || GF.tipo || GF.area || GF.conj) limparFiltros(); else gApply(0.3, true)
    setAutoFit(false)
  }
  selecionar(n.id)
  requestAnimationFrame(() => requestAnimationFrame(() => cosCenter(n)))
}

/* ── projetos, cores e comunidades ── */
function mostrarProjeto(p: string, on: boolean): void { if (on) PJ_OFF.delete(p); else PJ_OFF.add(p); pjSave(); gApply(0.3, true) }
function mostrarTodos(): void { PJ_OFF.clear(); pjSave(); gApply(0.3, true) }
/* troca de cor: repinta as estrelas sem redesenhar a legenda (o seletor de cor aberto fecharia) */
function corMudou(): void { if (G) G.nodes.forEach(n => { n._c = null }); pcSaveSoon(); painelDoNo(); configuracoes(); cosRequest() }
function trocarCor(p: string, c0: string): void { const c = pcCor(c0); if (!c) return; if (c === pcPadrao(p)) delete PC[p]; else PC[p] = c; corMudou() }
function coresPadrao(): void { pcLimpar(); corMudou(); legenda() }
function corPor(v: 'projeto' | 'comunidade'): void { GF.cor = v; prefSet('vault-panel:cor-por', v); if (G) G.nodes.forEach(n => { n._c = null }); legenda(); painelDoNo(); cosRequest() }
function isolarComunidade(c: number): void {
  GF.com = GF.com === c ? null : c
  recentrar()
  gApply(0.4, true); setTimeout(cosFit, RM ? 0 : 700)
}

/** gaveta do Método com os números deste vault (comunidades e a ponte mais forte) */
export function abrirMetodo(secao: string, opener: HTMLElement | null): void {
  const M = GR && GR.metricas, C = (M && M.comunidades) || [], PT = (M && M.pontes) || []
  const nome = (id: string) => { const n = G && G.byId.get(id); return n ? n.lab : id }
  const p0 = PT[0]
  abrirMetodoNaGaveta({ quando: hhmm(GR && 'gerado_em' in GR ? GR.gerado_em : null), comunidades: C.length,
    maiores: C.slice(0, 5).map(c => comNome(c.id) + ' (' + nfmt(c.n) + ')').join(', '),
    ponte: p0 ? { nome: nome(p0.id), pc: p0.pc, comunidades: p0.comunidades } : null }, secao, opener)
}

/* ── ações dos painéis ── */
const ACOES_DO_NO: AcoesDoNo = {
  selecionar: (id, centralizar) => selecionar(id, !!centralizar),
  isolarComunidade, abrirMetodo, abrirSpec: (slug, el) => pagina.abrirSpec(slug, el),
  centralizar: n => cosCenter(n), fixar,
  mostrarNoMapa: n => {
    if (n.projeto && PJ_OFF.has(n.projeto)) mostrarProjeto(n.projeto, true)
    limparFiltros()
    if (gIsOrphanAdr(n) && !GF.orfaos) { GF.orfaos = true; gApply(0.3) }
    selecionar(n.id, true)
  },
}
const ACOES_DA_LEGENDA: AcoesDaLegenda = {
  mostrarProjeto, mostrarTodos, trocarCor, coresPadrao, corPor, isolarComunidade, revelar, abrirMetodo,
  filtro: (k, on) => {
    if (k === 'anexos') { GF.anexos = on; prefSet('vault-panel:anexos', on ? 1 : 0); gApply(0.3, true) }
    else if (k === 'orfaos') { GF.orfaos = on; prefSet('vault-panel:adrs-orfaos', on ? 1 : 0); gApply(0.3, true) }
    else { GF.cit = on; prefSet('vault-panel:citacoes', on ? 1 : 0); gApply(0.8, true) }
  },
}
const ACOES_DAS_CONFIGURACOES: AcoesDasConfiguracoes = {
  minimizar: () => gUI!.cfgSet(false),
  vista: v => {
    GF.vista = v as Vista; try { localStorage.setItem('vault-panel:vista', v) } catch { /* sem armazenamento */ }
    if (gSim) forcasDaVista()
    recentrar(); gApply(0.9, true)
  },
  soltarFixados: soltarTodos,
  filtros: ACOES_DA_LEGENDA,
}
const ACOES_DAS_FERRAMENTAS: AcoesDasFerramentas = {
  configuracoes: () => gUI!.cfgSet(!!gUI!.force.hidden),
  cfgAberta: () => !!(gUI && !gUI.force.hidden),
}

/* ── redesenhos ── */
/** painel de detalhe do nó selecionado */
export function painelDoNo(): void {
  if (!gUI) return
  const n = gSel && G ? G.byId.get(gSel) || null : null
  gUI.panel.hidden = !n
  gUI.noRender(n, ACOES_DO_NO)
}
function configuracoes(): void { if (gUI) gUI.cfgRender(ACOES_DAS_CONFIGURACOES) }
function legendaLateral(): void {
  if (!fUI) return
  if (!fUI.legRender) fUI.legRender = ilhaDaLegenda(fUI.leg)
  fUI.legRender(ACOES_DA_LEGENDA)
}
/** contagem, legenda da lateral e a caixa Configurações (dependem do recorte) */
function legenda(): void {
  if (!gUI || !fUI || !G) return
  fUI.sub.textContent = plural(gVN.length, 'estrela', 'estrelas') + ' no mapa · ' + plural(gVL.length, 'ligação', 'ligações')
  legendaLateral()
  configuracoes()
}
/** aviso sobre o mapa enquanto o grafo recalcula ou se o recálculo falhou */
export function estadoDoGrafo(): void {
  if (!gUI) { if (pagina.abaAtiva() === 'grafo') pagina.mostrarGrafo(); return }
  const m = gUI.msg, quando = GR ? hhmm('gerado_em' in GR ? GR.gerado_em : null) : ''   // o universo não traz a hora: "—"
  m.replaceChildren()
  if (GR_EST === 'pendente' || GR_EST === 'recalculando') {
    m.hidden = false; m.append(h('span', { class: 'ld' }), h('span', null, 'recalculando… mantendo o grafo de ' + quando))
  } else if (GR_EST === 'erro' || GR_EST === 'indisponivel') {
    m.hidden = false; m.append(warnIcon(), h('span', null, (GR_MSG || 'falha ao recalcular') + ' — mantendo o grafo de ' + quando))
  } else m.hidden = true
}
/* tudo que depende do modelo do grafo (ao montar e a cada versão nova) */
function preencher(alpha: number): void {
  legenda(); estadoDoGrafo(); painelDoNo()
  gApply(alpha, false)
}
function semGrafo(host: HTMLElement): void {
  const msg = GR_EST === 'indisponivel' || GR_EST === 'erro' ? (GR_MSG || 'Grafo indisponível.')
    : GR_EST === 'ausente' ? 'Este retrato foi gerado sem o grafo (--no-graph). Rode "python3 vault_status.py" sem --no-graph, ou abra o painel ao vivo: ./vault-panel.sh open'
      : 'Recalculando o grafo… (a primeira montagem leva alguns segundos)'
  host.replaceChildren(h('div', { class: 'card' }, h('h2', null, 'AI Second Brain'), h('p', { class: 'empty' }, msg)))
}

/* ── montagem ── */
function montarMapa(): void {
  if (!GR) return
  if (!G) gBuild()
  const wrap = h('div', { class: 'gwrap' })
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Mapa de força do vault: cada nó é um doc e cada aresta um link. A busca da lateral encontra qualquer doc do mapa e o painel de detalhe lista as ligações dele.' }) as HTMLCanvasElement
  const cfgAberto = (() => {
    try { const v = localStorage.getItem('vault-panel:config-aberta'); return v == null ? !matchMedia('(max-width: 760px)').matches : v === '1' }
    catch { return true }
  })()
  /* quem abre as configurações é a engrenagem do cabeçalho da lateral; sobre o mapa fica só a reserva, visível com a
     lateral recolhida ou em tela cheia (CSS .gcfg-reserva) */
  const gear = fUI && fUI.gear
  if (gear) gear.setAttribute('aria-expanded', String(cfgAberto))
  const force = h('div', { class: 'gforce', id: 'g-config', role: 'region', 'aria-label': 'Configurações do grafo', hidden: !cfgAberto || null })
  const tools = h('div', { class: 'gtools' }), iso = h('div', { class: 'giso', role: 'status', hidden: true })
  const panel = h('aside', { class: 'gpanel', 'aria-label': 'Detalhe do nó selecionado' })
  const ui: Mapa = {
    wrap, canvas, panel, force, tools, iso, msg: h('div', { class: 'gmsg', hidden: true, role: 'status' }), dica: criarDica(GTOUCH), alvo: criarAlvo(),
    cfgSet: open => {
      force.hidden = !open; ui.toolsRender(ACOES_DAS_FERRAMENTAS)
      if (gear) gear.setAttribute('aria-expanded', String(open))
      wrap.classList.toggle('cfg-aberta', open)   // aberta: os botões sobre o grafo saem
      try { localStorage.setItem('vault-panel:config-aberta', open ? '1' : '0') } catch { /* sem armazenamento */ }
      if (open) force.querySelector<HTMLElement>('.gfhead .btn')!.focus({ preventScroll: true })
      else (gear && gear.getClientRects().length ? gear : tools.querySelector<HTMLElement>('.gcfg-reserva')!).focus({ preventScroll: true })
    },
    toolsRender: ilhaDasFerramentas(tools), cfgRender: ilhaDasConfiguracoes(force), isoRender: ilhaDoIsolamento(iso), noRender: ilhaDoNo(panel),
  }
  gUI = ui
  ui.toolsRender(ACOES_DAS_FERRAMENTAS)
  configuracoes()
  wrap.append(canvas, ui.msg, ui.dica.el, tools, force, ui.alvo.el, iso)
  wrap.classList.toggle('cfg-aberta', cfgAberto)
  iniciarCanvas(canvas, wrap)
  preencher(1)
  gResume()
}

/** monta a aba (na 1ª vez) e o mapa */
export function montarAbaGrafo(): void {
  if (!fUI) {
    const col = h('aside', { class: 'fcol', id: 'f-lateral', 'aria-label': 'Legenda do mapa' })
    /* engrenagem copiada do geomarketing (app/geo/web/src/painel/TituloDaEngrenagem.tsx), mesmo desenho */
    const gsvg = sv('svg', { class: 'marca__engrenagem', viewBox: '0 0 24 24', width: '22', height: '22', 'aria-hidden': 'true', focusable: 'false' })
    gsvg.appendChild(sv('path', { fill: 'currentColor', d: 'M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.48a.5.5 0 0 0 .12.64l2.03 1.58a7.43 7.43 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .6.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.54a.5.5 0 0 0 .49.42h3.8a.5.5 0 0 0 .49-.42l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96a.5.5 0 0 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z' }))
    const htxt = h('span', { class: 'marca__texto' }, 'AI Second Brain'), h1 = h('h1', { class: 'marca__titulo', 'aria-busy': 'false' }, htxt)
    const gear = h('button', { type: 'button', class: 'marca__botao', 'aria-label': 'Configurações', title: 'Configurações do grafo: filtros, tela e forças',
      'aria-controls': 'g-config', 'aria-expanded': 'false', onclick: () => { if (gUI) gUI.cfgSet(!!gUI.force.hidden) } }, gsvg) as HTMLButtonElement
    const busca = h('div', { class: 'fbusca', role: 'search' })
    fUI = { gear, sub: h('p', { class: 'fsub' }), leg: h('div', { class: 'lg' }), map: h('div', { class: 'fmap' }) }
    ilhaDaBusca(busca)(revelar)
    definirEngrenagem({ h1, texto: htxt, icone: gsvg })
    definirHostDaPaleta(fUI.map)   // o tema pode mudar os tokens de cor no contêiner do mapa
    col.append(h('div', { class: 'fhead marca' }, h1, gear), fUI.sub, busca, fUI.leg)
    document.getElementById('p-grafo')!.replaceChildren(h('div', { id: 'foco', class: TELA.recolhida ? 'recolhida' : null }, col, fUI.map))
  }
  if (!GR) { fUI.sub.textContent = ''; legendaLateral(); semGrafo(fUI.map); return }
  if (!gUI) {
    /* o motor monta fora da página (tamanho 0): parte do tamanho da área do mapa para o zoom inicial */
    const r = fUI.map.getBoundingClientRect()
    tamanhoInicial(r.width, r.height)
    montarMapa()
    if (!gUI) return
  }
  const ui = gUI as Mapa
  if (ui.wrap.parentNode !== fUI.map) fUI.map.replaceChildren(ui.wrap, ui.panel)
  gSize(); painelDoNo(); legenda(); cosRequest()
}
/** contêiner do mapa (o indicador ao vivo fica sobre ele na aba Grafo); null antes de a aba montar */
export function areaDoMapa(): HTMLElement | null { return fUI ? fUI.map : null }

/** grafo novo do servidor: redesenha sem mexer nas posições quando só as métricas mudaram */
export function aplicarGrafo(ng: Grafo): void {
  const prevSig = G ? G.sig : null
  setGrafo(ng)
  gBuild()
  if (gUI) preencher(G!.sig === prevSig ? 0 : 0.12)
  else if (pagina.abaAtiva() === 'grafo') pagina.mostrarGrafo()   // fora da aba: monta quando ela abrir (o tamanho depende dela)
}

/** ganchos do motor: o que redesenhar quando o recorte muda, e o que fazer com seleção, arraste e dica */
export const ganchosDoMotor = {
  abaAberta: () => pagina.abaAtiva() === 'grafo',
  aoRecortar: () => { configuracoes(); legenda(); isolamento() },
  selecionar: (id: string | null) => selecionar(id), fixar, isolar,
  dica: () => { if (gUI) gUI.dica.mostrar() },
  alvoDeSoltar: (st: '' | 'on' | 'ativo') => { if (gUI) gUI.alvo.estado(st) },
  sobreOAlvo: (src: MouseEvent | TouchEvent | null) => !!(gUI && gUI.alvo.sobre(src)),
}

/* menu de tema (panels/Tema.tsx): ao trocar, redesenha o que pinta pelo tema */
export function montarTema(): void {
  montarMenuDeTema(() => { temaMudou(); if (G) G.nodes.forEach(n => { n._c = null }); configuracoes(); cosRequest() })
}
