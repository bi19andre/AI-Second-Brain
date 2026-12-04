// Modelo do mapa: os nós e ligações do /graph.json com o que o desenho precisa (índice, grupo de cor, camada,
// posição inicial, raio), as adjacências e o recorte do que aparece (filtros, busca, conjunto, isolamento).
// Funções puras sobre o modelo que recebem; quem guarda o modelo da tela é o motor.
import type { Metricas, No, NoDoUniverso } from '../contract/schema'
import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force'
import { fold } from '../lib/texto'
import { CAMADAS, CAM_GAP, CAM_K, GF, GKIND, KIND_L, type Grupo } from './config'

type NoDoServidor = No & Partial<Pick<NoDoUniverso, 'projeto' | 'og'>>

/** nó do mapa: o do servidor + o que o painel calcula; os campos do universo 3D (sx, sf, _c…) são do desenho */
export interface NoG extends NoDoServidor, SimulationNodeDatum {
  i: number
  /** tipo fino (spec_aux separado de spec) */
  tk: string
  grp: Grupo
  deg: number
  lab: string
  /** texto de busca (sem acento, minúsculo) */
  _hay: string
  /** camada da vista Camadas (índice em CAMADAS) */
  cam: number
  /** raio-alvo dentro do anel da camada */
  camR?: number
  r?: number
  /** ligações visíveis do nó (força de cada ligação) */
  vd?: number
  /** sem ligação visível: anel dos órfãos, fora da física */
  orf?: boolean
  /* desenho do universo (graph/universo.ts) */
  /** profundidade (-1,7..1,7), suavizada pelos vizinhos */
  z3?: number
  /** cintilação e balanço próprios do doc */
  cw?: { p: number; f1: number; f2: number; f3: number; amp: number }
  /** órbita no anel dos órfãos: ângulo, raio relativo, velocidade */
  ob?: { a: number; r: number; w: number }
  /** posição girada no plano da física, perspectiva e profundidade */
  sx?: number; sy?: number; sf?: number; sz?: number
  /** posição e raio na tela (px), brilho do quadro */
  px?: number; py?: number; pr?: number; tw?: number
  /** cor do quadro (cache: zera quando a cor muda) */
  _c?: string | null
  /** largura do rótulo medida, para o tamanho e o texto de então */
  _lw?: number; _lwF?: number; _lwT?: string
  [desenho: string]: unknown
}

export interface LigacaoG extends SimulationLinkDatum<NoG> {
  source: NoG
  target: NoG
  /** ligação que o Obsidian também desenha (as outras são citações) */
  ex: boolean
}

export interface Modelo {
  nodes: NoG[]
  links: LigacaoG[]
  /** vizinhos de cada nó (índices), sem direção */
  adj: Set<number>[]
  ins: number[][]
  outs: number[][]
  byId: Map<string, NoG>
  prMax: number
  /** posição no ranking do PageRank (1 = o maior) */
  prRank: Map<string, number>
  byPr: NoG[]
  /** assinatura da ESTRUTURA (ids + arestas): versão nova que só mudou métricas não reaquece a simulação */
  sig: string
}

/* o vault_graph chama de "spec" tudo que está em 01_Specs/** (templates de e-mail/form/LP, _template, _arquivadas);
   aqui spec = 1º nível sem o _template.md, o mesmo recorte da aba Andamento — o resto vira "spec_aux". No universo o
   id vem com a pasta do projeto na frente (Alfa_dev/01_Specs/x.md): conta o caminho dentro do projeto */
export function gTk(n: { tipo: string; id: string; projeto?: string }): string {
  if (n.tipo !== 'spec') return n.tipo
  const id = n.projeto && n.id.startsWith(n.projeto + '/') ? n.id.slice(n.projeto.length + 1) : n.id
  return /^01_Specs\/[^/]+\.md$/.test(id) && id !== '01_Specs/_template.md' ? 'spec' : 'spec_aux'
}
export function kindL(n: { tk: string }): string { return KIND_L[n.tk] || n.tk }

/* vista Camadas: a pasta da convenção vale em QUALQUER nível do caminho (seção com estrutura própria, como
   BI19_dev/geo/00_Context, cai na camada certa, não em Outros). Specs = 01_Specs; Contexto = 00_Context, glossário
   e o CLAUDE.md (porta de entrada) de cada projeto ou seção; Memória = 02_Memory, a memória do agente e os MEMORY.md
   (índices de memória); QA = 03_QA; Outros = o que sobra. Anexo segue a pasta onde está (os prints de 03_QA são QA) */
export function gCamada(n: { id: string; tipo: string }): number {
  const id = n.id, nome = id.slice(id.lastIndexOf('/') + 1), pasta = (p: string) => new RegExp('(^|/)' + p + '/').test(id)
  if (n.tipo === 'spec' || pasta('01_Specs')) return 0
  if (GKIND[n.tipo] === 'ctx' || pasta('00_Context') || pasta('03_Glossary') || nome === 'CLAUDE.md') return 1
  if (n.tipo === 'adr' || n.tipo === 'memoria' || pasta('02_Memory') || nome === 'MEMORY.md') return 2
  if (pasta('03_QA')) return 3
  return 4
}

/** hash estável de um texto em [0, 1) (FNV-1a + mistura): sorteio que não muda entre recargas */
export function cosHash(str: string, salt?: number): number {
  let h = 2166136261 ^ (salt || 0)
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

export function gRadius(n: NoG, G: Pick<Modelo, 'prMax'>): number {
  return GF.pr ? 2.2 + 24 * Math.sqrt(n.pagerank / G.prMax) : 3 + Math.sqrt(Math.max(1, n.deg)) * 1.35
}
export function gIsOrphanAdr(n: { tipo: string; grau_in: number }): boolean { return n.tipo === 'adr' && n.grau_in === 0 }

/** monta o modelo; nó que já existia em `anterior` mantém a posição */
export function montarModelo(GR: { nos: NoDoServidor[]; arestas: [number, number, 0 | 1][] }, anterior: Map<string, NoG> | null): Modelo {
  const nodes: NoG[] = GR.nos.map((n, i) => {
    const o = anterior ? anterior.get(n.id) : null
    const tk = gTk(n)
    const node: NoG = Object.assign({}, n, { i, tk, grp: tk === 'spec_aux' ? 'mem' as Grupo : (GKIND[n.tipo] || 'mem'),
      deg: n.grau_in + n.grau_out, lab: n.rotulo, _hay: fold(n.rotulo + ' ' + n.id), cam: 0 })
    node.cam = gCamada(node)
    if (o && o.x != null) { node.x = o.x; node.y = o.y }
    return node
  })
  const byId = new Map(nodes.map(n => [n.id, n]))
  const adj = nodes.map(() => new Set<number>()), ins = nodes.map((): number[] => []), outs = nodes.map((): number[] => [])
  const links: LigacaoG[] = []
  for (const e of GR.arestas) {
    const a = nodes[e[0]], b = nodes[e[1]]
    if (!a || !b) continue
    links.push({ source: a, target: b, ex: e[2] !== 0 })
    adj[a.i].add(b.i); adj[b.i].add(a.i); outs[a.i].push(b.i); ins[b.i].push(a.i)
  }
  let prMax = 1e-9; nodes.forEach(n => { if (n.pagerank > prMax) prMax = n.pagerank })
  const prRank = new Map(nodes.slice().sort((a, b) => b.pagerank - a.pagerank).map((n, k) => [n.id, k + 1]))
  const byPr = nodes.slice().sort((a, b) => b.pagerank - a.pagerank)
  let hs = 2166136261 >>> 0
  const mix = (v: number) => { hs = Math.imul(hs ^ v, 16777619) >>> 0 }
  for (const n of GR.nos) { for (let c = 0; c < n.id.length; c++) mix(n.id.charCodeAt(c)); mix(10) }
  for (const e of GR.arestas) { mix(e[0]); mix(e[1] + 1e6) }
  const G: Modelo = { nodes, links, adj, ins, outs, byId, prMax, prRank, byPr, sig: GR.nos.length + ':' + GR.arestas.length + ':' + hs }
  gSeed(nodes, adj)
  nodes.forEach(n => { n.r = gRadius(n, G) })
  return G
}

/* posição inicial: nó que já existia mantém a sua; novo nasce perto de um vizinho posicionado, senão no setor
   da sua área (o d3-force só acomoda — sem layout pré-calculado no servidor) */
export function gSeed(nodes: NoG[], adj: Set<number>[]): void {
  const areas = [...new Set(nodes.map(n => n.area))].sort()
  const R0 = 14 * Math.sqrt(nodes.length)
  const ctr = new Map(areas.map((a, k) => { const t = 2 * Math.PI * k / areas.length; return [a, [Math.cos(t) * R0, Math.sin(t) * R0]] }))
  let seed = 7
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  for (const n of nodes) {
    if (n.x != null) continue
    let base: number[] | null = null
    for (const j of adj[n.i]) { const m = nodes[j]; if (m.x != null) { base = [m.x, m.y!]; break } }
    const c = base || ctr.get(n.area)!, r = (base ? 24 : R0 * 0.35) * Math.sqrt(rnd()), t = 2 * Math.PI * rnd()
    n.x = c[0] + r * Math.cos(t); n.y = c[1] + r * Math.sin(t)
  }
}

/** ids de um conjunto da lista de saúde do grafo (órfãos, hubs…) */
export function gConjIds(k: string, G: Modelo, M: Metricas): string[] {
  switch (k) {
    case 'orfaos': return M.orfaos
    case 'adrs_nunca_citados': return M.adrs_nunca_citados
    case 'nao_resolvidas': return [...new Set(M.nao_resolvidas.map(r => r.origem))]
    case 'working': return M.working
    case 'arquivados': return M.arquivados.ids
    case 'ilhas': return M.componentes.ilhas.flat().concat(G.nodes.filter(n => n.deg === 0).map(n => n.id))
    case 'hubs': return M.hubs.map(x => x.id)
  }
  return []
}

/* o nó e os relacionados até `prof` saltos pelas ligações que o mapa desenha (citação só com o interruptor):
   Map índice → distância (0 = o próprio nó) */
export function gIsoSet(G: Modelo, n: NoG, prof?: number): Map<number, number> {
  prof = prof || 1
  const viz = new Map<number, number[]>()
  for (const l of G.links) {
    if (!(GF.cit || l.ex)) continue
    const a = l.source.i, b = l.target.i
    if (!viz.has(a)) viz.set(a, []); if (!viz.has(b)) viz.set(b, [])
    viz.get(a)!.push(b); viz.get(b)!.push(a)
  }
  const dist = new Map([[n.i, 0]])
  let fila = [n.i]
  for (let d = 1; d <= prof && fila.length; d++) {
    const prox: number[] = []
    for (const i of fila) for (const j of (viz.get(i) || [])) if (!dist.has(j)) { dist.set(j, d); prox.push(j) }
    fila = prox
  }
  return dist
}

export interface Recorte {
  /** aparece no mapa (por índice) */
  vis: boolean[]
  /** passou no filtro (os demais visíveis são vizinhos, esmaecidos) */
  base: boolean[]
  recorte: boolean
}

/** o que aparece. `iso` = pilha de isolamentos (o topo manda; doc que sumiu sai da pilha); `ocultos` = projetos
 *  desligados na legenda. Comunidade escolhida que sumiu numa versão nova volta para nenhuma (GF.com = null) */
export function gCompute(G: Modelo, M: Metricas, iso: string[], ocultos: Set<string>): Recorte {
  while (iso.length && !G.byId.has(iso[iso.length - 1])) iso.pop()
  if (iso.length) {      /* isolado: só o nó e os relacionados, por cima de filtros, busca e projetos ocultos;
                            com 2 ou 3 saltos, quem está além do 1º salto sai esmaecido (fora de base) */
    const dist = gIsoSet(G, G.byId.get(iso[iso.length - 1])!, GF.isoProf)
    const vis = G.nodes.map(n => dist.has(n.i))
    return { vis, base: G.nodes.map(n => dist.has(n.i) && dist.get(n.i)! <= 1), recorte: GF.isoProf > 1 }
  }
  if (GF.com != null) {  /* comunidade escolhida na legenda: só ela */
    const vis = G.nodes.map(n => n.com === GF.com)
    if (vis.some(Boolean)) return { vis, base: vis.slice(), recorte: false }
    GF.com = null
  }
  const N = G.nodes, conj = GF.conj ? new Set(gConjIds(GF.conj, G, M)) : null
  const words = GF.q ? fold(GF.q).split(/\s+/).filter(Boolean) : []
  const recorte = !!(GF.tipo || GF.area || conj || words.length)
  const base = N.map(n => (!GF.tipo || n.tk === GF.tipo) && (!GF.area || n.area === GF.area) &&
    (!conj || conj.has(n.id)) && (!words.length || words.every(w => n._hay.includes(w))))
  const vis = base.slice()
  if (recorte && GF.viz) N.forEach((_n, i) => { if (base[i]) G.adj[i].forEach(j => { vis[j] = true }) })
  /* ADR órfão (ninguém cita) só aparece com "Incluir ADRs órfãos" — ou quando é o próprio conjunto escolhido */
  if (!GF.orfaos) N.forEach((n, i) => { if (vis[i] && gIsOrphanAdr(n) && !(conj && conj.has(n.id))) vis[i] = false })
  if (!GF.anexos) N.forEach((n, i) => { if (n.tipo === 'anexo') { vis[i] = false; base[i] = false } })
  /* projetos desligados na legenda do universo: filtro duro (nem como vizinho do recorte) */
  if (ocultos.size) N.forEach((n, i) => { if (ocultos.has(n.projeto as string)) { vis[i] = false; base[i] = false } })
  return { vis, base, recorte }
}

export interface Anel { l: string; n: number; rin: number; rout: number }

/* anéis da vista Camadas sobre os nós visíveis: área de cada anel ∝ número de docs dele (a densidade do disco livre),
   folga CAM_GAP entre anéis; camada vazia não ocupa lugar. Cada doc ganha um raio-alvo estável dentro do seu anel
   (sorteio uniforme em área, n.camR), que a força radial persegue: o anel enche por inteiro em vez de virar um
   círculo fino */
export function gCamadasCalc(visiveis: NoG[]): Anel[] {
  const cnt = CAMADAS.map(() => 0)
  for (const n of visiveis) cnt[n.cam]++
  let rin = 0
  const CAM = CAMADAS.map((c, k) => {
    if (!cnt[k]) return { l: c.l, n: 0, rin, rout: rin }
    const a = k && rin ? rin + CAM_GAP : rin, b = Math.sqrt(a * a + CAM_K * CAM_K * cnt[k])
    rin = b
    return { l: c.l, n: cnt[k], rin: a, rout: b }
  })
  for (const n of visiveis) {
    const c = CAM[n.cam], u = cosHash(n.id, 91)
    n.camR = Math.sqrt(c.rin * c.rin + u * (c.rout * c.rout - c.rin * c.rin))
  }
  return CAM
}

/** círculo de um projeto na vista Projetos: centro e raios no plano da física (forcas.ts, gForcaCirculos) */
export interface Circulo {
  x: number; y: number
  /** o que o projeto ocupa de fato (≤ Rmax) */
  R: number
  /** a parede: área ∝ docs do projeto */
  Rmax: number
  n: number
  c: number
  sx?: number; sy?: number; vx?: number; vy?: number; d2?: number[] | null
}

/** círculos dos projetos visíveis; o que já existia mantém centro e raio (sem salto quando o recorte muda) */
export function gCirculosCalc(visiveis: NoG[], anterior: Map<string, Circulo>): Map<string, Circulo> {
  const cnt = new Map<string, number>()
  for (const n of visiveis) if (n.projeto) cnt.set(n.projeto, (cnt.get(n.projeto) || 0) + 1)
  const novo = new Map<string, Circulo>()
  for (const [p, c] of cnt) {
    const o = anterior.get(p), Rmax = CAM_K * Math.sqrt(c)
    novo.set(p, { x: o ? o.x : 0, y: o ? o.y : 0, n: c, c: 0, Rmax, R: o ? Math.min(o.R, Rmax) : Rmax })
  }
  return novo
}
