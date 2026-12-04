// Modo ao vivo: o servidor local avisa pelo SSE (/events, event: versao) e a página busca o que mudou
// (/data.json do projeto aberto, /graph.json). Aqui fica só o protocolo (conexão, versões, buscas sem sobreposição);
// o que fazer com os dados novos e como mostrar o estado é da tela, pelos ganchos.
import type { Grafo, Status, Versao } from '../contract/schema'
import { LIVE } from './boot'
import { GR, GR_VERSAO, setEstadoDoGrafo } from './grafo'
import { outroProjeto, projUrl } from './projeto'
import { D } from './status'

export type Conexao = 'retrato' | 'conectando' | 'ao-vivo' | 'reconectando'
export type Carga = 's' | 'g'   // status (/data.json) ou grafo (/graph.json)

export interface Ganchos {
  /** status novo: troca os dados preservando a tela (aba, filtros, gaveta, rolagem) */
  aplicarStatus(st: Status): void
  aplicarGrafo(g: Grafo): void
  /** o recálculo do grafo mudou de estado (GR_EST/GR_MSG) */
  estadoDoGrafoMudou(): void
  /** chegou dado novo desta carga (a tela decide se pisca o indicador) */
  piscar(k: Carga): void
  /** conexão, aviso ou relógio mudaram: redesenhar o indicador */
  mudou(): void
  /** começou ou terminou uma busca (ocupado()) */
  ocupacaoMudou(): void
}

export interface Ambiente {
  buscar: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>
  EventSource: new (url: string) => Pick<EventSource, 'addEventListener' | 'close' | 'readyState' | 'onerror'>
  agora: () => number
  depois: (f: () => void, ms: number) => unknown
  aCada: (f: () => void, ms: number) => unknown
}

const nada = () => {}
let G: Ganchos = { aplicarStatus: nada, aplicarGrafo: nada, estadoDoGrafoMudou: nada, piscar: nada, mudou: nada, ocupacaoMudou: nada }
let A: Ambiente = {
  buscar: url => fetch(url, { cache: 'no-store' }),
  EventSource: globalThis.EventSource,
  agora: () => Date.now(),
  depois: (f, ms) => setTimeout(f, ms),
  aCada: (f, ms) => setInterval(f, ms),
}

export const SEM_PING_MS = 45000    // o servidor manda ping a cada ~15 s: sem nada por 45 s, a conexão está muda
export const RECRIAR_MS = 3000      // o navegador desistiu de reconectar (CLOSED): recria depois disto

export let conexao: Conexao = LIVE ? 'conectando' : 'retrato'
export let ultimoAviso: Versao | null = null
/** Date.now() do último aviso ou ping; 0 = nunca */
export let ultimoContato = 0

const busy: Record<Carga, boolean> = { s: false, g: false }
const again: Record<Carga, boolean> = { s: false, g: false }
let es: InstanceType<Ambiente['EventSource']> | null = null

/** liga os ganchos da tela (e, nos testes, o ambiente falso); vale também fora do ao vivo (troca de projeto) */
export function registrar(ganchos: Ganchos, ambiente?: Partial<Ambiente>): void {
  G = ganchos
  if (ambiente) A = { ...A, ...ambiente }
}

export function ocupado(): boolean { return busy.s || busy.g }

/** o aviso mais recente pede dado que a página não tem? busca */
export function conferir(): void {
  const v = ultimoAviso
  if (!v) return
  if (v.instancia !== D.instancia || v.versao_status !== D.versao) void buscar('s')
  if (v.versao_grafo > 0 && (!GR || v.instancia !== GR_VERSAO.instancia || v.versao_grafo !== GR_VERSAO.versao)) void buscar('g')
}

/** uma busca por carga; pedido no meio de outra vira uma conferência quando ela acaba */
export async function buscar(k: Carga, forcar = false): Promise<void> {
  if (busy[k]) { again[k] = true; return }
  busy[k] = true; G.ocupacaoMudou()
  try {
    const r = await A.buscar(k === 's' ? projUrl() : 'graph.json')
    if (r.ok) {
      const data = await r.json() as Status | Grafo
      // outro projeto: o servidor devolve o mesmo modelo enquanto nada muda — só redesenha se mudou
      const novo = k !== 's' || forcar || data.gerado_em !== D.gerado_em || (data as Status).projeto !== D.projeto
      if (k === 's') { if (novo) G.aplicarStatus(data as Status) } else G.aplicarGrafo(data as Grafo)
      if (novo) G.piscar(k)
      G.mudou()
    }
  } catch { /* servidor caiu no meio: o EventSource reconecta e o próximo aviso tenta de novo */ }
  finally { busy[k] = false; G.ocupacaoMudou(); if (again[k]) { again[k] = false; conferir() } }
}

function aoAviso(v: Versao): void {
  ultimoAviso = v; ultimoContato = A.agora()
  conexao = 'ao-vivo'
  if (setEstadoDoGrafo(v.grafo_estado, v.grafo_msg)) G.estadoDoGrafoMudou()
  conferir()
  G.mudou()
}

function conectar(): void {
  if (es) { try { es.close() } catch { /* já fechado */ } }
  const fonte = es = new A.EventSource('events')
  fonte.addEventListener('versao', ev => {
    let v: Versao | null = null
    try { v = JSON.parse((ev as MessageEvent).data) } catch { /* aviso truncado: o próximo vem inteiro */ }
    if (v) aoAviso(v)
  })
  fonte.addEventListener('ping', () => {
    ultimoContato = A.agora()
    if (conexao !== 'ao-vivo') { conexao = 'ao-vivo'; G.mudou() }
    if (outroProjeto()) void buscar('s')   // outro projeto: confere a cada ping (o aviso de versão é do principal)
  })
  fonte.onerror = () => {
    if (conexao !== 'reconectando') { conexao = 'reconectando'; G.mudou() }
    if (fonte.readyState === 2) A.depois(conectar, RECRIAR_MS)
  }
}

/** abre o SSE e o relógio do indicador (1 s), que também derruba e refaz a conexão muda */
export function iniciar(): void {
  conectar()
  A.aCada(() => {
    if (ultimoContato && A.agora() - ultimoContato > SEM_PING_MS) { ultimoContato = A.agora(); conexao = 'reconectando'; conectar() }
    G.mudou()
  }, 1000)
}
