// Projeto aberto no painel (o seletor do título): specs, ADRs e anotações dele; o grafo segue o vault inteiro.
// A escolha fica no navegador. O principal (o do servidor) vem em /data.json; os outros, em /data.json?projeto=.
import { BOOT } from './boot'

const CHAVE = 'vault-panel:projeto'

export const BASE_PROJ = BOOT.status.projeto || ''
export let PROJ = (() => { try { return localStorage.getItem(CHAVE) || '' } catch { return '' } })()

export function setProj(p: string): void {
  PROJ = p
  try { localStorage.setItem(CHAVE, p) } catch { /* navegador sem armazenamento: vale só nesta aba */ }
}

/** está num projeto que não é o principal? */
export function outroProjeto(): boolean { return !!PROJ && PROJ !== BASE_PROJ }

export function projUrl(): string { return 'data.json' + (outroProjeto() ? '?projeto=' + encodeURIComponent(PROJ) : '') }
