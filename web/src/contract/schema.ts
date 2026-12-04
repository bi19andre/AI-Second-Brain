// Contrato back ↔ front: a carga que o Python embute na página (#dados) e serve em /data.json e /graph.json, e o
// aviso do SSE (/events).
// Fonte do formato: server/secondbrain/model/ (status.py, specs.py, adrs.py, notes.py, graph_model.py) e graph.py.
// Schemas ESTRITOS (campo a mais, a menos ou com tipo trocado reprova): web/test/contract.test.ts valida a fixture
// que o Python gera (server/tests/contrato.py), e server/tests/test_contrato.py barra o Python que mudou de formato
// sem regravar a fixture. O app importa só os TIPOS (import type): o zod não entra no bundle.
import { z } from 'zod'

const int = z.int()
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)          // AAAA-MM-DD
const dataHora = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/)
const contagem = z.record(z.string(), int)                    // chaves que são dados (status, tipo de nó)

// ── /data.json: status do projeto (specs, ADRs, notas) ─────────────────────────────────────────────────────

export const SpecStatus = z.enum(['rascunho', 'aprovada', 'em-desenvolvimento', 'implementada', 'arquivada',
  'estudo', 'guia', 'desconhecido'])
export const AdrStatus = z.enum(['aceito', 'substituído', 'revertido', 'proposto', 'outro', 'arquivado'])

const PontoDoHistorico = z.strictObject({
  data, status: SpecStatus, feitos: int, total: int, crit_feitos: int, crit_total: int,
  hoje: z.literal(true).optional(),                            // só o ponto de hoje (o arquivo vivo)
})

export const Spec = z.strictObject({
  slug: z.string(),
  arquivo: z.string(),
  titulo: z.string(),
  status: SpecStatus,
  status_bruto: z.string(),
  status_fonte: z.enum(['frontmatter', 'corpo', '_INDEX']).nullable(),
  status_texto: z.string(),
  arquivada: z.boolean(),
  conta_parada: z.boolean(),
  index: z.strictObject({ tag: z.string(), status: SpecStatus, pct: int.nullable(), secao: z.string() }).nullable(),
  status_divergente: z.boolean(),
  andamento_pct: int.nullable(),
  andamento_fonte: z.string().nullable(),
  checkboxes: z.strictObject({ feitos: int, total: int, crit_feitos: int, crit_total: int }),
  criterios: z.strictObject({
    feitos: int, total: int, base: z.enum(['secoes', 'arquivo']),
    secoes: z.array(z.strictObject({ titulo: z.string(), feitos: int, total: int })),
  }),
  criada_em: data.nullable(),
  criada_aproximada: z.boolean(),
  criada_fonte: z.string(),
  primeira_aparicao_git: data.nullable(),
  renomeada_de: z.array(z.string()),
  arquivado_em: data.nullable(),
  motivo: z.string().nullable(),
  substituido_por: z.string().nullable(),
  ultima_mudanca: data.nullable(),
  historico: z.array(PontoDoHistorico),
  adrs: z.array(z.strictObject({ id: z.string(), via: z.enum(['spec', 'adr', 'ambos']) })),
  notas: z.array(z.string()),
  ultima_atividade: data.nullable(),
  ultima_atividade_fonte: z.string().nullable(),                 // "spec", "nota" ou o id do ADR
  dias_parada: int.nullable(),
  parada: z.boolean(),
})

export const Adr = z.strictObject({
  id: z.string(),
  num: int.nullable(),                                           // arquivo ADR-*.md sem número
  arquivo: z.string(),
  titulo: z.string(),
  data: data.nullable(),
  data_aproximada: z.boolean(),
  status: AdrStatus,
  arquivado: z.boolean(),
  status_bruto: z.string(),
  modulo_bruto: z.string(),
  modulo: z.string(),
  specs: z.array(z.string()),
  ampla: z.boolean(),                                            // cita ≥ regras.ligacao_ampla specs
})

export const Nota = z.strictObject({
  id: z.string(),
  arquivo: z.string(),
  titulo: z.string(),
  data: data.nullable(),
  tipo: z.enum(['sessao', 'anotacao']),
  consolidada: z.boolean(),
  pendencias: z.boolean(),
  specs: z.array(z.string()),
  ampla: z.boolean(),
})

export const Resumo = z.strictObject({
  specs_total: int, specs_abertas: int, specs_arquivadas: int, specs_por_status: contagem,
  specs_paradas_30d: int, specs_com_pct_index: int,
  adrs_total: int, adrs_por_status: contagem, adrs_arquivados: int, adrs_data_aproximada: int, adrs_sem_data: int,
  notas_total: int, notas_por_tipo: contagem, notas_consolidadas: int, notas_pendencias: int,
  ligacoes_spec_adr: int, ligacoes_spec_nota: int,
  historico_inicio: data.nullable(),
  mudancas_mecanicas_ignoradas: int,
  git_erros: z.array(z.string()),
  // só com o histórico git (sem --no-history)
  commits_specs_repo: int.optional(), versoes_specs_lidas: int.optional(), commits_specs_vault: int.optional(),
  commits_inbox_repo: int.optional(),
})

export const Status = z.strictObject({
  gerado_em: dataHora,
  hoje: data,
  fuso: z.string(),
  com_historico: z.boolean(),
  tempo_s: z.number(),
  regras: z.strictObject({
    parada_dias: int, status_que_param: z.array(SpecStatus), ligacao_ampla: int, linha_em_massa: int,
  }),
  projeto: z.string(),
  projetos: z.array(z.string()),
  fontes: z.strictObject({
    vault: z.string(), index: z.string(), repo: z.string(), obsidian_base: z.string().nullable(),
    historico_specs: z.string(), historico_vault: z.string(), inbox_git: z.string(),
  }),
  resumo: Resumo,
  specs: z.array(Spec),
  adrs: z.array(Adr),
  notas: z.array(Nota),
  versao: int.optional(),                                        // só no modo ao vivo
  instancia: z.string().optional(),
})

// ── /graph.json: grafo do projeto principal + universo (o vault inteiro) ────────────────────────────────────

export const TipoDeNo = z.enum(['memoria', 'adr', 'spec', 'modulo', 'componente', 'engenharia', 'contexto',
  'glossario', 'outro', 'anexo'])

const noBase = {
  id: z.string(),                                                // caminho relativo ao vault; "memoria/…" = memória do agente
  caminho: z.string(),
  rotulo: z.string(),
  tipo: TipoDeNo,
  area: z.string(),
  grau_in: int,
  grau_out: int,
  pagerank: z.number(),
  working: z.boolean(),
  arquivado: z.boolean(),
  com: int,                                                      // comunidade (Louvain); -1 = sem
  pc: z.number(),                                                // coeficiente de participação (pontes)
}
export const No = z.strictObject(noBase)
export const NoDoUniverso = z.strictObject({
  ...noBase,
  projeto: z.string(),                                           // 1ª pasta; "memoria-agente" e "(raiz)" à parte
  og: int,                                                       // grupo de cor do Obsidian; -1 = nenhum
})

/** [origem, destino, explícita]: índices em `nos`; 0 = citação (ADR-NNN, caminho em crase), que o Obsidian não desenha */
export const Aresta = z.tuple([int, int, z.union([z.literal(0), z.literal(1)])])

export const Metricas = z.strictObject({
  nos: int, arestas: int, contexto: int, adrs: int, specs: int,
  orfaos: z.array(z.string()),
  adrs_nunca_citados: z.array(z.string()),
  nao_resolvidas: z.array(z.strictObject({ origem: z.string(), alvo: z.string() })),
  hubs: z.array(z.strictObject({ id: z.string(), grau: int, grau_in: int, grau_out: int })),
  pagerank_top: z.array(z.strictObject({ id: z.string(), pagerank: z.number() })),
  componentes: z.strictObject({ total: int, maior: int, isolados: int, ilhas: z.array(z.array(z.string())) }),
  working: z.array(z.string()),
  arquivados: z.strictObject({ total: int, por_tipo: contagem, ids: z.array(z.string()) }),
  comunidades: z.array(z.strictObject({ id: int, n: int, top: z.array(z.string()) })),
  pontes: z.array(z.strictObject({ id: z.string(), pc: z.number(), comunidades: int, grau: int })),
})

export const Universo = z.strictObject({
  nos: z.array(NoDoUniverso),
  arestas: z.array(Aresta),
  metricas: Metricas,
  universo: z.literal(true),
  grupos: z.array(z.strictObject({ query: z.string(), cor: z.string().regex(/^#[0-9a-f]{6}$/), rotulo: z.string() })),
  raiz: z.string(),
  obsidian_raiz: z.string().nullable(),
  projetos: z.array(z.string()),
  memoria_dir: z.string(),
  tempo_s: z.number(),
})

export const Grafo = z.strictObject({
  nos: z.array(No),
  arestas: z.array(Aresta),
  metricas: Metricas,
  gerado_em: dataHora,
  tempo_s: z.number(),
  vault: z.string(),
  memoria_dir: z.string(),
  universo: Universo.nullable(),                                 // null se o universo falhou (cai para o projeto)
  versao: int.optional(),                                        // só no modo ao vivo
  instancia: z.string().optional(),
})

// ── #dados: a carga embutida na página ─────────────────────────────────────────────────────────────────────

export const GrafoEstado = z.enum(['pronto', 'ausente', 'indisponivel', 'erro', 'recalculando', 'pendente'])

export const Boot = z.strictObject({
  modo: z.enum(['ao-vivo', 'retrato']),
  instancia: z.string().optional(),                              // só no modo ao vivo
  grafo_estado: GrafoEstado,
  grafo_msg: z.string().nullable(),
  status: Status,
  grafo: Grafo.nullable(),
})

// ── /events: o aviso do SSE (event: versao), mandado a cada mudança de versão ou de estado ─────────────────

export const Versao = z.strictObject({
  instancia: z.string(),                                         // muda quando o servidor reinicia
  versao_status: int,                                            // compare com Status.versao (0 = nada publicado ainda)
  versao_grafo: int,                                             // compare com Grafo.versao (o de cima, não o do universo)
  grafo_estado: GrafoEstado,
  grafo_msg: z.string().nullable(),
  gerado_em: dataHora.nullable(),
  grafo_gerado_em: dataHora.nullable(),
  status_erro: z.string().nullable(),                            // a última reconstrução do status falhou
  status_erro_em: dataHora.nullable(),
})

export type SpecStatus = z.infer<typeof SpecStatus>
export type AdrStatus = z.infer<typeof AdrStatus>
export type Spec = z.infer<typeof Spec>
export type Adr = z.infer<typeof Adr>
export type Nota = z.infer<typeof Nota>
export type Resumo = z.infer<typeof Resumo>
export type Status = z.infer<typeof Status>
export type TipoDeNo = z.infer<typeof TipoDeNo>
export type No = z.infer<typeof No>
export type NoDoUniverso = z.infer<typeof NoDoUniverso>
export type Aresta = z.infer<typeof Aresta>
export type Metricas = z.infer<typeof Metricas>
export type Universo = z.infer<typeof Universo>
export type Grafo = z.infer<typeof Grafo>
export type GrafoEstado = z.infer<typeof GrafoEstado>
export type Boot = z.infer<typeof Boot>
export type Versao = z.infer<typeof Versao>
