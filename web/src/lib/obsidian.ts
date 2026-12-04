// "Abrir no Obsidian": obsidian://open?path=<caminho absoluto como o Obsidian o vê>. O servidor manda a base (Windows,
// Linux e Mac o próprio caminho; WSL o caminho do Windows): no universo a raiz do vault inteiro, senão a do projeto.
import type { Universo } from '../contract/schema'
import { GR } from '../data/grafo'
import { D } from '../data/status'

export function obsHref(rel: string | null | undefined): string | null {
  if (!rel || rel.slice(0, 8) === 'memoria/') return null
  const U = GR && GR.universo === true ? GR as Universo : null
  const uni = U && U.obsidian_raiz && (rel.indexOf('/') < 0 || (U.projetos || []).indexOf(rel.split('/')[0]) >= 0)
  const b = uni ? U!.obsidian_raiz : (D.fontes && D.fontes.obsidian_base)
  if (!b) return null
  const sep = b.indexOf('\\') >= 0 ? '\\' : '/'   // base do Windows usa "\\"; Linux e Mac, "/"
  return 'obsidian://open?path=' + encodeURIComponent(b + sep + rel.split('/').join(sep))
}

/** nota de sessão já consolidada saiu do inbox: o arquivo não existe mais no vault */
export function notaRel(n: { tipo: string; consolidada?: boolean; arquivo: string }): string | null {
  return n.tipo === 'sessao' && n.consolidada ? null : n.arquivo
}
