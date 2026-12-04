// Tela cheia e coluna lateral recolhida: estado único, quem desenha botões se inscreve (aoMudarTela). A lateral
// recolhida fica salva; a tela cheia pede o modo do navegador e sai dele com Esc (a gaveta aberta tem prioridade).
export const TELA = {
  cheia: false,
  recolhida: (() => { try { return localStorage.getItem('vault-panel:lateral-recolhida') === '1' } catch { return false } })(),
}
const ouvintes = new Set<() => void>()
const avisa = () => ouvintes.forEach(f => f())
/** inscreve quem redesenha com a tela; devolve o cancelamento */
export function aoMudarTela(f: () => void): () => void { ouvintes.add(f); return () => ouvintes.delete(f) }

export function telaCheia(on: boolean): void {
  TELA.cheia = !!on
  const de = document.documentElement
  de.classList.toggle('tela-cheia', TELA.cheia)
  if (TELA.cheia && !document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().catch(() => {})
  if (!TELA.cheia && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {})
  avisa()
}
export function lateralRecolher(on: boolean): void {
  TELA.recolhida = !!on
  const f = document.getElementById('foco')
  if (f) f.classList.toggle('recolhida', TELA.recolhida)
  try { localStorage.setItem('vault-panel:lateral-recolhida', TELA.recolhida ? '1' : '0') } catch { /* sem armazenamento */ }
  avisa()
}

document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && TELA.cheia) telaCheia(false) })
document.addEventListener('keydown', e => {   // Esc sai da tela cheia quando o navegador não entrou nela
  if (e.key !== 'Escape' || !TELA.cheia || document.fullscreenElement || document.documentElement.classList.contains('noscroll')) return
  const t = e.target as Element | null
  if (t && t.closest && t.closest('input, select, textarea')) return
  telaCheia(false)
})
