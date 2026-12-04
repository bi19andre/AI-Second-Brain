// Nós fixados pelo usuário: id → [x, y] no plano da física (estável sob o giro do universo), salvos neste navegador.
import { prefJson, prefSetJson } from '../lib/prefs'
import type { Modelo } from './modelo'

export const PIN_KEY = 'vault-panel:fixados'

export const PIN: Map<string, [number, number]> = (() => {
  const o = prefJson(PIN_KEY)
  return new Map(Object.entries(o && typeof o === 'object' ? o : {})
    .filter((e): e is [string, [number, number]] => Array.isArray(e[1]) && e[1].length === 2 && e[1].every(c => typeof c === 'number' && isFinite(c))))
})()

export function pinSave(): void { prefSetJson(PIN_KEY, Object.fromEntries(PIN)) }

/** prende no lugar salvo os nós fixados que existem no modelo */
export function pinAplicar(G: Modelo | null): void {
  if (!G) return
  for (const n of G.nodes) { const q = PIN.get(n.id); if (q) { n.fx = n.x = q[0]; n.fy = n.y = q[1] } }
}

/** fixados que existem no modelo (os de docs que sumiram ficam salvos, mas não contam) */
export function pinConta(G: Modelo | null): number { let c = 0; if (G) for (const id of PIN.keys()) if (G.byId.has(id)) c++; return c }
