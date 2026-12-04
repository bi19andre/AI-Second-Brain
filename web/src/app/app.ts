// A página: as abas (menu lateral, teclado, endereço #aba), o que cada aba desenha, a gaveta da spec, o cabeçalho e o
// rodapé, o indicador ao vivo e a partida (dados, modo ao vivo, tamanho da janela). A aba Grafo é app/abaGrafo.ts.
import type { Status } from '../contract/schema'
import { LIVE } from '../data/boot'
import { buscar as liveFetch, iniciar as liveIniciar, registrar as liveRegistrar } from '../data/aoVivo'
import { GR, specGid } from '../data/grafo'
import { BASE_PROJ, PROJ, setProj } from '../data/projeto'
import { D, setStatus } from '../data/status'
import { G, gBuild, gPause, gSize, registrarMotor } from '../graph/motor'
import { cosRequest } from '../graph/universo'
import { debounce } from '../lib/texto'
import { avisarAoVivo, montarIndicadorAoVivo, piscarAoVivo } from '../panels/AoVivo'
import { medirCabecalho, montarCabecalho } from '../panels/Cabecalho'
import { engSync } from '../panels/engrenagem'
import { abrirSpec as abrirSpecNaGaveta, fecharGaveta, specDaGaveta } from '../panels/Gaveta'
import { ilhaDeAdrs, ilhaDeLinha, ilhaDeNotas, ilhaDeSpecs } from '../panels/ilhas'
import { h } from '../ui/dom'
import { ico } from '../ui/icons'
import { hideTip } from '../ui/tooltip'
import {
  aplicarGrafo, areaDoMapa, estadoDoGrafo, ganchosDoMotor, ligarAbaGrafo, montarAbaGrafo, montarTema, painelDoNo, selecionar,
} from './abaGrafo'

const PANEL = document.getElementById('panel')!     // quem rola é o painel (moldura do bi19), não a janela

/* ── gaveta da spec (panels/Gaveta.tsx) ── */
function verNoGrafo(slug: string): void { show('grafo'); selecionar(specGid(slug), true) }
function abrirSpec(slug: string, opener: HTMLElement | null, manter = false): void {
  const gid = specGid(slug)
  abrirSpecNaGaveta(slug, opener, { aoVivo: LIVE,
    verNoGrafo: G && G.byId.has(gid) ? () => { fecharGaveta(true); verNoGrafo(slug) } : null }, manter)
}

/* ── abas ── */
let specsRender: ReturnType<typeof ilhaDeSpecs> | null = null, linhaRender: ReturnType<typeof ilhaDeLinha> | null = null
let adrsRender: ReturnType<typeof ilhaDeAdrs> | null = null, notasRender: ReturnType<typeof ilhaDeNotas> | null = null
const aba = (id: string) => document.getElementById('p-' + id)!
function abaSpecs(): void {
  if (!specsRender) specsRender = ilhaDeSpecs(aba('specs'))
  specsRender({ specs: D.specs, regras: D.regras, abrirSpec, foraDoGrafo: slug => !(G && G.byId.has(specGid(slug))), verNoGrafo })
}
function abaLinha(): void {
  if (!linhaRender) linhaRender = ilhaDeLinha(aba('linha'))
  hideTip()
  linhaRender({ specs: D.specs, historicoInicio: D.resumo.historico_inicio, abrirSpec })
}
function abaAdrs(): void {
  if (!adrsRender) adrsRender = ilhaDeAdrs(aba('adrs'))
  hideTip()
  adrsRender({ adrs: D.adrs, abrirSpec })
}
function abaNotas(): void {
  if (!notasRender) notasRender = ilhaDeNotas(aba('notas'))
  hideTip()
  notasRender({ notas: D.notas, abrirSpec })
}
function abaGrafo(): void { montarAbaGrafo(); placeLive(); engSync() }

const TABS = [{ id: 'grafo', l: 'Grafo do vault', c: 'Grafo', i: 'orbit', f: abaGrafo },
  { id: 'specs', l: 'Specs', c: 'Specs', i: 'square-kanban', f: abaSpecs },
  { id: 'linha', l: 'Linha do tempo', c: 'Linha', i: 'chart-gantt', f: abaLinha },
  { id: 'adrs', l: 'ADRs', c: 'ADRs', i: 'scroll-text', f: abaAdrs },
  { id: 'notas', l: 'Anotações', c: 'Notas', i: 'notebook-pen', f: abaNotas }]
let active = 'specs'

function show(id0: string): void {
  const id = TABS.some(t => t.id === id0) ? id0 : 'grafo'
  if (active === 'grafo' && id !== 'grafo') gPause()
  active = id; hideTip()
  PANEL.classList.toggle('is-uni', id === 'grafo')  // antes de desenhar: o tamanho do mapa depende disso
  TABS.forEach(t => {
    const b = document.getElementById('tab-' + t.id)!
    b.setAttribute('aria-selected', String(t.id === id)); b.tabIndex = t.id === id ? 0 : -1
    aba(t.id).hidden = t.id !== id
  })
  TABS.find(t => t.id === id)!.f()
  placeLive()
  try { history.replaceState(null, '', '#' + id) } catch { /* file:// sem histórico */ }
}

/* ── indicador ao vivo: no cabeçalho; na aba Grafo (sem cabeçalho), sobre o mapa, no canto inferior direito ── */
const liveEl = document.getElementById('live')!
const liveHome = liveEl.parentNode as HTMLElement
function placeLive(): void {
  const mapa = areaDoMapa(), dest = active === 'grafo' && mapa ? mapa : liveHome
  if (liveEl.parentNode !== dest) dest.appendChild(liveEl)
}

/* dados novos: troca D e redesenha preservando aba, filtros, busca, ordenação, gaveta aberta e rolagem */
function aplicarStatus(nd: Status): void {
  const sy = PANEL.scrollTop
  setStatus(nd); cabecalho()
  if (active === 'grafo') painelDoNo()
  else TABS.find(t => t.id === active)!.f()
  const dsl = specDaGaveta()   // gaveta da spec aberta: redesenha no lugar (rolagem e foco ficam)
  if (dsl) abrirSpec(dsl, null, true)
  PANEL.scrollTop = sy
}

let cabecalho: () => void = () => {}

/** liga tudo e abre na aba do endereço (ou no Grafo) */
export function iniciarPagina(): void {
  const nav = document.getElementById('tabs')!
  TABS.forEach((t, i) => {
    // item do menu: ícone + rótulo curto; o nome acessível (e a dica) é o longo
    const b = h('button', { type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-controls': 'p-' + t.id, 'aria-label': t.l, title: t.l, onclick: () => show(t.id) },
      ico(t.i), h('span', { 'aria-hidden': 'true' }, t.c))
    b.addEventListener('keydown', e => {
      const nx = e.key === 'ArrowDown' || e.key === 'ArrowRight', pv = e.key === 'ArrowUp' || e.key === 'ArrowLeft'
      if (!nx && !pv) return
      e.preventDefault()
      const j = (i + (nx ? 1 : TABS.length - 1)) % TABS.length
      show(TABS[j].id); document.getElementById('tab-' + TABS[j].id)!.focus()
    })
    nav.appendChild(b)
  })
  addEventListener('hashchange', () => { const id = (location.hash || '').slice(1); if (id && id !== active) show(id) })
  ligarAbaGrafo({ abaAtiva: () => active, abrirSpec: (slug, el) => abrirSpec(slug, el), mostrarGrafo: abaGrafo })
  montarTema()
  cabecalho = montarCabecalho(p => { setProj(p); liveFetch('s', true) })
  montarIndicadorAoVivo(liveEl)   // panels/AoVivo.tsx: o mesmo indicador vai no topo da gaveta da spec
  liveRegistrar({
    aplicarStatus,
    aplicarGrafo: ng => { const sy = PANEL.scrollTop; aplicarGrafo(ng); PANEL.scrollTop = sy },
    estadoDoGrafoMudou: () => { if (GR) estadoDoGrafo(); else if (active === 'grafo') abaGrafo() },
    piscar: k => { if (k === 's' || active === 'grafo') piscarAoVivo() },
    mudou: () => { avisarAoVivo(); engSync() },
    ocupacaoMudou: engSync,
  })
  registrarMotor(ganchosDoMotor)
  if (GR) gBuild()
  cabecalho()
  avisarAoVivo(); engSync()
  medirCabecalho()
  if (LIVE) liveIniciar()
  addEventListener('resize', debounce(() => {
    medirCabecalho()
    if (active === 'grafo') { gSize(); cosRequest() }
  }, 160))
  show((location.hash || '').slice(1) || 'grafo')
  if (LIVE && PROJ && PROJ !== BASE_PROJ) liveFetch('s', true)   // abre no projeto que a pessoa escolheu da última vez
}

