// Cores dos projetos no universo e projetos desligados na legenda, salvos neste navegador. Padrão: os 8 maiores
// projetos (por número de docs) ganham a paleta, o resto fica neutro; a escolha do usuário vence o padrão.
// PC e PJ_OFF são objetos compartilhados: mude as propriedades/itens, nunca troque o objeto.
import type { Modelo } from './modelo'

export const PC_KEY = 'vault-panel:cores-dos-projetos', PJ_KEY = 'vault-panel:projetos-ocultos'
/* EXCEÇÃO ao design system: 8 projetos com cor própria e editável (data-1…6 + Outros não cobre); proposta pendente */
export const PC_PALETA = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767']
export const PC_NEUTRO = '#b9ad9f'

/** cor válida (#rrggbb, minúscula) ou null */
export function pcCor(c: unknown): string | null { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null }

function pcLoad(): Record<string, string> {
  try {
    const o: unknown = JSON.parse(localStorage.getItem(PC_KEY) || '{}'), r: Record<string, string> = {}
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { const c = pcCor(v); if (c) r[String(k)] = c }
    return r
  } catch { return {} }
}
function pjLoad(): string[] {
  try { const a: unknown = JSON.parse(localStorage.getItem(PJ_KEY) || '[]'); return Array.isArray(a) ? a.map(String) : [] } catch { return [] }
}

/** projeto → cor escolhida (`__anexos` = cor dos anexos) */
export const PC: Record<string, string> = pcLoad()
/** projetos desligados na legenda (saem do mapa) */
export const PJ_OFF: Set<string> = new Set(pjLoad())
try { ['vault-panel:grupos-de-cor', 'vault-panel:grupos-ocultos', 'vault-panel:cor'].forEach(k => localStorage.removeItem(k)) } catch { /* sem storage */ }

let pcSaveT: ReturnType<typeof setTimeout> | undefined
/** grava as cores daqui a 300 ms (o seletor de cor dispara a cada movimento) */
export function pcSaveSoon(): void {
  clearTimeout(pcSaveT)
  pcSaveT = setTimeout(() => { try { localStorage.setItem(PC_KEY, JSON.stringify(PC)) } catch { /* sem storage */ } }, 300)
}
export function pjSave(): void { try { localStorage.setItem(PJ_KEY, JSON.stringify([...PJ_OFF])) } catch { /* sem storage */ } }
/** apaga todas as escolhas de cor (volta ao padrão) */
export function pcLimpar(): void { for (const k of Object.keys(PC)) delete PC[k] }

export function pjNome(p: string): string { return p === '(raiz)' ? 'raiz do vault' : p === 'memoria-agente' ? 'memória do agente' : p }

/* projetos do modelo, do maior para o menor (anexo conta quase nada: projeto só de anexos fica no fim). Recalculado
   quando o motor monta um modelo novo (os projetos podem ter mudado) */
let LISTA: { p: string; n: number }[] = []
let PADRAO = new Map<string, string>()
export function projetosDoModelo(G: Modelo | null): void {
  const c = new Map<string, number>()
  if (G) G.nodes.forEach(n => { if (n.projeto) c.set(n.projeto, (c.get(n.projeto) || 0) + (n.tipo === 'anexo' ? 1e-6 : 1)) })
  LISTA = [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([p, n]) => ({ p, n: Math.round(n) }))
  PADRAO = new Map(LISTA.map((x, k) => [x.p, PC_PALETA[k] || PC_NEUTRO]))
}
export function pjLista(): { p: string; n: number }[] { return LISTA }
export function pcPadrao(p: string): string { return PADRAO.get(p) || PC_NEUTRO }
export function pjCor(p: string): string { return PC[p] || pcPadrao(p) }
/** comunidade (Louvain): as 8 maiores ganham a paleta, o resto fica neutro */
export function comCor(c: number): string { return c >= 0 && c < PC_PALETA.length ? PC_PALETA[c] : PC_NEUTRO }
