// Status das specs na tela: ciclo de vida = rampa ordinal de uma cor (claro → escuro), cores por var(--st-*).
import { h } from './dom'
import { ico } from './icons'

export const ST: Record<string, { l: string; c: string }> = {
  'rascunho':          {l:'Rascunho',           c:'var(--st-rascunho)'},
  'aprovada':          {l:'Aprovada',           c:'var(--st-aprovada)'},
  'em-desenvolvimento':{l:'Em desenvolvimento', c:'var(--st-dev)'},
  'implementada':      {l:'Implementada',       c:'var(--st-impl)'},
  'estudo':            {l:'Estudo',             c:'var(--st-estudo)'},
  'guia':              {l:'Guia / doc viva',    c:'var(--st-guia)'},
  'desconhecido':      {l:'Sem status',         c:'var(--st-desconhecido)'},
  'arquivada':         {l:'Arquivada',          c:'var(--st-arquivada)'},
  'sem-historico':     {l:'Antes do histórico', c:'url(#hatch)'},
}
export const ST_LEGEND = ['rascunho', 'aprovada', 'em-desenvolvimento', 'implementada', 'estudo', 'guia', 'desconhecido',
  'arquivada', 'sem-historico']
export const GROUPS = [
  {k:'em-desenvolvimento', l:'Em desenvolvimento', st:['em-desenvolvimento']},
  {k:'aprovada',           l:'Aprovadas',          st:['aprovada']},
  {k:'rascunho',           l:'Rascunhos',          st:['rascunho']},
  {k:'implementada',       l:'Implementadas',      st:['implementada']},
  {k:'estudo-guia',        l:'Estudos e guias',    st:['estudo', 'guia']},
  {k:'desconhecido',       l:'Sem status declarado', st:['desconhecido']},
  {k:'arquivada',          l:'Arquivadas',         st:['arquivada']},
]
export function stm(k: string) { return ST[k] || ST.desconhecido }
export function swatch(k: string, cls?: string): HTMLElement {
  if (k === 'sem-historico') return h('span', {class:(cls || 'dot') + ' hatch'})
  if (k === 'desconhecido') return h('span', {class:(cls || 'dot') + ' outline'})   // contorno tracejado
  return h('span', {class:cls || 'dot', style:'background:' + stm(k).c})
}
export function badge(k: string): HTMLElement {
  return h('span', {class:'badge', title:stm(k).l}, swatch(k), h('span', {class:'bl'}, stm(k).l))
}
export function warnIcon(): SVGElement { const s = ico('triangle-alert'); s.classList.add('warnicon'); return s }
