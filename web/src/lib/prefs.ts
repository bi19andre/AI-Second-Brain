// Preferências da tela salvas neste navegador (localStorage). Navegador sem armazenamento (modo privado restrito,
// arquivo aberto com política fechada): vale o padrão, e gravar não faz nada.

/** inteiro salvo, preso em [min, max]; ausente ou inválido = padrão */
export function prefGet(key: string, def: number, min: number, max: number): number {
  try { const v = parseInt(localStorage.getItem(key) as string, 10); return isFinite(v) ? Math.max(min, Math.min(max, v)) : def } catch { return def }
}

/** número salvo (com fração), preso em [min, max] */
export function prefGetF(key: string, def: number, min: number, max: number): number {
  try { const v = parseFloat(localStorage.getItem(key) as string); return isFinite(v) ? Math.max(min, Math.min(max, v)) : def } catch { return def }
}

/** um dos valores aceitos; qualquer outro (ou nada) = padrão */
export function prefEscolha<T extends string>(key: string, aceitos: readonly T[], def: T): T {
  try { const v = localStorage.getItem(key) as T; return aceitos.includes(v) ? v : def } catch { return def }
}

export function prefSet(key: string, v: string | number): void {
  try { localStorage.setItem(key, String(v)) } catch { /* sem armazenamento */ }
}

/** JSON salvo; ausente, inválido ou sem armazenamento = null */
export function prefJson(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null }
}

export function prefSetJson(key: string, v: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* sem armazenamento */ }
}
