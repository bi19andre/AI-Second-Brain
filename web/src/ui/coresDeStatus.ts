// Cores dos status das specs: editáveis na legenda da Linha do tempo, salvas neste navegador, valem no painel
// inteiro (todas as telas pintam por var(--st-*)). Aplicadas ao carregar o módulo. STC é compartilhado: mude as
// chaves, nunca troque o objeto.
import { prefJson, prefSetJson } from '../lib/prefs'
import { stm } from './status'

const STC_KEY = 'vault-panel:cores-status'
export const ST_EDIT = ['rascunho', 'aprovada', 'em-desenvolvimento', 'implementada', 'estudo', 'guia', 'arquivada']
/** variável CSS do status (--st-…) */
export const ST_VAR = (k: string): string => (/var\((--[\w-]+)\)/.exec(stm(k).c) || [])[1]
/** cor de fábrica de cada status editável (lida do CSS) */
export const ST_PADRAO: Record<string, string> = {}
/** cores escolhidas (só as que diferem da de fábrica) */
export const STC: Record<string, string> = (() => { const o = prefJson(STC_KEY); return o && typeof o === 'object' ? { ...(o as Record<string, string>) } : {} })()

const raiz = document.documentElement
;(function stcInit() {
  const cs = getComputedStyle(raiz)
  ST_EDIT.forEach(k => { ST_PADRAO[k] = cs.getPropertyValue(ST_VAR(k)).trim().toLowerCase() })
  ST_EDIT.forEach(k => {
    if (/^#[0-9a-f]{6}$/i.test(STC[k] || '')) raiz.style.setProperty(ST_VAR(k), STC[k])
    else delete STC[k]
  })
})()

/** troca a cor de um status (a de fábrica apaga a escolha) */
export function stcSet(k: string, c: string): void {
  if (c.toLowerCase() === ST_PADRAO[k]) { delete STC[k]; raiz.style.removeProperty(ST_VAR(k)) }
  else { STC[k] = c; raiz.style.setProperty(ST_VAR(k), c) }
  prefSetJson(STC_KEY, STC)
}
/** volta todas às cores de fábrica */
export function stcLimpar(): void {
  ST_EDIT.forEach(k => { delete STC[k]; raiz.style.removeProperty(ST_VAR(k)) })
  prefSetJson(STC_KEY, STC)
}
