// Configuração do mapa do vault: filtros e preferências (GF), tipos e grupos de doc, camadas e a aparência dos anéis
// e círculos. Tudo aqui é objeto compartilhado: quem importa muda as propriedades (GF.q = …), nunca o objeto.
import { prefEscolha, prefGet, prefGetF, prefJson, prefSetJson } from '../lib/prefs'

/* física do mapa: padrão = o grafo do Obsidian do vault (graph.json: centro 0,13, distância 30, repulsão 20; força dos
   links 0,24). Escalas do Obsidian: repulsão 0–20 × REP_K = forceManyBody do d3; centro 0–1 × CEN_K = forceX/forceY.
   Centro contra repulsão = disco de densidade uniforme (o "jeito Obsidian"). Chaves novas: o padrão vale de novo */
export const FIS_PADRAO = { cent: 0.13, lf: 0.24, ld: 30, rep: 20, sep: 0 }
export const REP_K = 8
export const CEN_K = 3   // medido: 0,13 aqui ≈ o disco do Obsidian em 0,13
export const FIS_K = { cent: 'vault-panel:fisica:centro', lf: 'vault-panel:fisica:link-forca', ld: 'vault-panel:fisica:link-dist',
  rep: 'vault-panel:fisica:repulsao', sep: 'vault-panel:fisica:separacao' }

export type Vista = 'livre' | 'camadas' | 'projetos'
export type Rotulos = 'nenhum' | 'foco' | 'principais'
export type Conjunto = '' | 'orfaos' | 'adrs_nunca_citados' | 'nao_resolvidas' | 'working' | 'arquivados' | 'ilhas' | 'hubs'

export interface FiltrosDoGrafo {
  q: string; tipo: string; area: string; conj: Conjunto | string
  /** recorte leva os vizinhos */
  viz: boolean
  /** ADR que ninguém cita */
  orfaos: boolean
  /** imagens e PDFs (só no universo) */
  anexos: boolean
  /** tamanho do nó pelo PageRank (senão pelo grau) */
  pr: boolean
  rq: string; todosT: boolean; todosR: boolean; todosC: boolean
  /** física: centro, força e distância das ligações, repulsão, separação dos projetos */
  cent: number; lf: number; ld: number; rep: number; sep: number
  /** citações (ADR-NNN, caminho em crase) também desenhadas e na física */
  cit: boolean
  apar: 'estrelas' | 'pontos'
  vista: Vista
  /** multiplicadores do tamanho dos nós e da grossura das ligações */
  tam: number; gross: number
  rot: Rotulos; rotTam: number
  /** isolamento: até quantos saltos do nó */
  isoProf: number
  cor: 'projeto' | 'comunidade'
  /** comunidade isolada na legenda; null = nenhuma */
  com: number | null
}

export const GF: FiltrosDoGrafo = {
  q: '', tipo: '', area: '', conj: '', viz: true,
  orfaos: prefGet('vault-panel:adrs-orfaos', 1, 0, 1) === 1, anexos: prefGet('vault-panel:anexos', 1, 0, 1) === 1,
  pr: true, rq: '', todosT: false, todosR: false, todosC: false,
  cent: prefGetF(FIS_K.cent, FIS_PADRAO.cent, 0, 1), lf: prefGetF(FIS_K.lf, FIS_PADRAO.lf, 0, 1),
  ld: prefGet(FIS_K.ld, FIS_PADRAO.ld, 30, 500), rep: prefGetF(FIS_K.rep, FIS_PADRAO.rep, 0, 20),
  sep: prefGetF(FIS_K.sep, FIS_PADRAO.sep, 0, 5),
  cit: prefGet('vault-panel:citacoes', 0, 0, 1) === 1,
  apar: prefEscolha('vault-panel:aparencia', ['estrelas', 'pontos'], 'estrelas'),
  vista: prefEscolha('vault-panel:vista', ['livre', 'camadas', 'projetos'], 'livre'),
  tam: prefGetF('vault-panel:tamanho-nos', 1, 0.3, 4), gross: prefGetF('vault-panel:grossura-links', 1, 0.2, 5),
  rot: prefEscolha('vault-panel:rotulos', ['nenhum', 'foco', 'principais'], 'foco'),
  rotTam: prefGetF('vault-panel:rotulos-tam', 11, 8, 20),
  isoProf: prefGet('vault-panel:isolamento-saltos', 1, 1, 3),
  cor: prefEscolha('vault-panel:cor-por', ['projeto', 'comunidade'], 'projeto'),
  com: null,
}

export function gEmCamadas(): boolean { return GF.vista === 'camadas' }
export function gEmProjetos(): boolean { return GF.vista === 'projetos' }
/** vistas de disco plano, sem anel de órfãos */
export function gPlano(): boolean { return gEmCamadas() || gEmProjetos() }

/* Cor = grupo de tipo de doc. Mapa de força = forma "dispersão": qualquer par de nós pode encostar, então só
   3 matizes categóricas (validadas todos-contra-todos, claro e escuro) + cinza "outros"; o tipo fino fica no
   filtro, na dica e no painel */
export type Grupo = 'ctx' | 'spec' | 'adr' | 'mem'
export const GKIND: Record<string, Grupo> = { modulo: 'ctx', componente: 'ctx', engenharia: 'ctx', contexto: 'ctx', glossario: 'ctx',
  spec: 'spec', adr: 'adr', memoria: 'mem', outro: 'mem', anexo: 'mem' }
export const GGROUPS: { k: Grupo; l: string; c: string; d?: string }[] = [
  { k: 'ctx', l: 'Contexto', c: 'var(--c1)', d: 'módulos, componentes, engenharia, glossário' },
  { k: 'spec', l: 'Specs', c: 'var(--c2)', d: 'as specs de 01_Specs (1º nível) — as mesmas da aba Andamento' },
  { k: 'adr', l: 'ADRs', c: 'var(--c3)' },
  { k: 'mem', l: 'Memória, templates e outros', c: 'var(--c-outros)', d: 'memória do agente, índices de 02_Memory, templates e subpastas de 01_Specs, docs soltos' },
]
export const KIND_L: Record<string, string> = { modulo: 'Módulo', componente: 'Componente', engenharia: 'Engenharia', contexto: 'Contexto',
  glossario: 'Glossário', spec: 'Spec', spec_aux: 'Template ou auxiliar de 01_Specs', adr: 'ADR', memoria: 'Memória', outro: 'Outro', anexo: 'Anexo' }

/* vista Camadas: anéis concêntricos, de dentro para fora (a regra de cada doc está em modelo.ts, gCamada) */
export const CAMADAS = [{ l: 'Specs' }, { l: 'Contexto' }, { l: 'Memória' }, { l: 'QA' }, { l: 'Outros' }]
/** área de cada anel ∝ docs dele (CAM_K² por doc); folga CAM_GAP entre anéis e entre os círculos dos projetos */
export const CAM_K = 28
export const CAM_GAP = 36

/* aparência dos anéis e do fundo de cada camada (seção Camadas das configurações), salva neste navegador:
   traço (tracejado · pontilhado · contínuo · sem), espessura e opacidade do anel; opacidade do fundo (0 = sem fundo) */
export type Traco = 'tracejado' | 'pontilhado' | 'continuo' | 'nenhum'
export interface AparenciaDoAnel { traco: Traco; esp: number; op: number; fundo: number }
interface ChavesDoAnel { traco: string; esp: string; op: string; fundo: string; cores: string }

export function aneisCarrega(k: ChavesDoAnel, PAD: AparenciaDoAnel): AparenciaDoAnel {
  return {
    traco: prefEscolha('vault-panel:' + k.traco, ['tracejado', 'pontilhado', 'continuo', 'nenhum'], PAD.traco),
    esp: prefGetF('vault-panel:' + k.esp, PAD.esp, 0.5, 4), op: prefGetF('vault-panel:' + k.op, PAD.op, 0.1, 1),
    fundo: prefGetF('vault-panel:' + k.fundo, PAD.fundo, 0, 0.6),
  }
}
export const ANEL_PADRAO: AparenciaDoAnel = { traco: 'tracejado', esp: 1, op: 0.8, fundo: 0 }
export const ANEL_K: ChavesDoAnel = { traco: 'anel-traco', esp: 'anel-esp', op: 'anel-op', fundo: 'camadas-fundo', cores: 'camadas-cores' }
export const ANEL = aneisCarrega(ANEL_K, ANEL_PADRAO)
/* círculos da vista Projetos: as mesmas opções dos anéis, salvas à parte; cores por projeto (null = a cor do projeto) */
export const CIR_PADRAO: AparenciaDoAnel = { traco: 'tracejado', esp: 1, op: 0.8, fundo: 0.06 }
export const CIR_K: ChavesDoAnel = { traco: 'circ-traco', esp: 'circ-esp', op: 'circ-op', fundo: 'circ-fundo', cores: 'circ-cores' }
export const CIR = aneisCarrega(CIR_K, CIR_PADRAO)

/** cores por projeto: anel e fundo (#rrggbb ou ausente = a do projeto) e fundo desligado */
export const CIR_COR: { anel: Record<string, string>; fundo: Record<string, string>; off: Record<string, boolean> } = (() => {
  const v = { anel: {}, fundo: {}, off: {} }
  const o = prefJson('vault-panel:' + CIR_K.cores) as Record<string, unknown> | null
  if (o) for (const k of ['anel', 'fundo', 'off'] as const) if (o[k] && typeof o[k] === 'object') Object.assign(v[k], o[k])
  return v
})()
export function cirCorSave(): void { prefSetJson('vault-panel:' + CIR_K.cores, CIR_COR) }

/** por camada: cor do anel (null = a das ligações do tema), do fundo (null = data-N do design system) e fundo desligado */
export const CAM_COR: { anel: (string | null)[]; fundo: (string | null)[]; off: boolean[] } = (() => {
  const v = { anel: [null, null, null, null, null], fundo: [null, null, null, null, null], off: [false, false, false, false, false] } as
    { anel: (string | null)[]; fundo: (string | null)[]; off: boolean[] }
  const o = prefJson('vault-panel:camadas-cores') as Record<string, unknown> | null
  if (o) for (const k of ['anel', 'fundo', 'off'] as const) if (Array.isArray(o[k])) (o[k] as never[]).slice(0, 5).forEach((x, i) => { v[k][i] = x })
  return v
})()
export function camCorSave(): void { prefSetJson('vault-panel:camadas-cores', CAM_COR) }
