// Engrenagem do cabeçalho da lateral = indicador de ocupado, cópia do TituloDaEngrenagem do geomarketing do bi19
// (app/geo/web/src/painel/TituloDaEngrenagem.tsx + puxarTitulo.ts): gira no sentido horário e enrola uma linha
// invisível que puxa o título até ele sumir atrás dela, letra por letra; sumida a última, inverte e devolve. Ocupado
// acabou no meio: inverte de onde está (nunca salta). Movimento reduzido: parada. Ocupado = buscando dados, grafo
// montando ou recalculando, ou sem contato com o servidor.
import { LIVE } from '../data/boot'
import { conexao, ocupado as buscando } from '../data/aoVivo'
import { GR_EST } from '../data/grafo'
import { RM } from '../graph/motor'

export interface Passo { avanco: number; sentido: -1 | 0 | 1 }
const PERNA_MS = 1200, CARRETEL_PX = 8, SUMICO = 0.3   // perna = puxar ou devolver; sumiço = fração do ícone

/** um passo da animação: avança no sentido, inverte nas pontas; parado só volta a andar com ocupado */
export function engProximo(a: Passo, dt: number, oc: boolean): Passo {
  let avanco = a.avanco, sentido = a.sentido
  if (sentido === 0) { if (!oc) return a; sentido = 1 }
  if (sentido === 1 && !oc) sentido = -1          // interrompido: devolve de onde está
  avanco += sentido * dt / PERNA_MS
  if (avanco >= 1) return { avanco: 1, sentido: -1 }  // sumiu a última letra: inverte
  if (avanco <= 0) return { avanco: 0, sentido: oc ? 1 : 0 }
  return { avanco, sentido }
}

export function ocupado(): boolean {
  return !!(buscando() || GR_EST === 'pendente' || GR_EST === 'recalculando' || (LIVE && conexao !== 'ao-vivo'))
}

interface Pecas { h1: HTMLElement; texto: HTMLElement; icone: SVGElement }
let pecas: Pecas | null = null
const ENG: { p: Passo; raf: number | null; oc: boolean; perc: number } = { p: { avanco: 0, sentido: 0 }, raf: null, oc: false, perc: 0 }

/** liga a engrenagem ao título da lateral (quando a aba Grafo monta) */
export function definirEngrenagem(p: Pecas): void { pecas = p }

/** confere se está ocupado e anda (ou devolve) o título */
export function engSync(): void {
  ENG.oc = ocupado()
  if (!pecas) return
  const { h1, texto: span, icone: svg } = pecas
  h1.setAttribute('aria-busy', String(ENG.oc))
  if (!ENG.oc || ENG.raf !== null || RM || !h1.getClientRects().length) return   // lateral oculta: liga quando voltar
  const ic = svg.getBoundingClientRect(), sumico = ic.left + ic.width * SUMICO
  ENG.perc = Math.max(0, sumico - span.getBoundingClientRect().left)
  h1.style.clipPath = 'inset(-4px ' + (-(sumico - h1.getBoundingClientRect().right)) + 'px -4px 0)'
  let antes = performance.now()
  const passo = (agora: number) => {
    const dt = Math.min(agora - antes, 50)   // aba em segundo plano não dá salto
    antes = agora
    ENG.p = engProximo(ENG.p, dt, ENG.oc)
    const a = ENG.p.avanco, d = a * a * (3 - 2 * a) * ENG.perc   // partida e chegada suaves
    span.style.transform = 'translateX(' + d + 'px)'
    svg.style.transform = 'rotate(' + (d / CARRETEL_PX * 180 / Math.PI) + 'deg)'
    if (ENG.p.sentido === 0) { ENG.raf = null; span.style.transform = svg.style.transform = h1.style.clipPath = ''; return }
    ENG.raf = requestAnimationFrame(passo)
  }
  ENG.raf = requestAnimationFrame(passo)
}
