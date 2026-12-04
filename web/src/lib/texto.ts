// Texto e números para a tela (pt-BR).
const NF = new Intl.NumberFormat('pt-BR')
export function nfmt(v: number): string { return NF.format(v) }
const PRF = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
/** PageRank com 4 casas */
export function fmtPr(v: number | null | undefined): string { return PRF.format(v || 0) }
export function plural(n: number, um: string, varios: string): string { return nfmt(n) + ' ' + (n === 1 ? um : varios) }
/** minúsculo e sem acento, para busca */
export function fold(s: unknown): string { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function debounce<A extends any[]>(fn: (...a: A) => void, ms: number): (...a: A) => void {
  let t: ReturnType<typeof setTimeout> | undefined
  return (...a: A) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms) }
}
/** markdown de título para texto: [[alvo|rótulo]] → rótulo, [[alvo]] → alvo, sem <br>, crases e asteriscos */
export function cleanMd(t: unknown): string {
  return String(t || '').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ').replace(/[`*]/g, '').trim()
}
/** título de spec sem o "Spec:" do começo nem o "— Spec" do fim */
export function shortTitle(t: unknown): string {
  return cleanMd(t).replace(/^\s*spec\s*[:—–-]\s*/i, '').replace(/\s*[—–-]\s*spec\s*$/i, '').trim()
}
