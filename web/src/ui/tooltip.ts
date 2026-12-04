// Tooltip único da página (#tip): valor primeiro, rótulo depois; chave de linha, não caixa. No toque o
// pointerleave vem logo após o pointerup: ali o tooltip fica até tocar fora ou rolar.
import { h } from './dom'
import { nfmt } from '../lib/texto'

export interface LinhaDaDica { l: string; v?: string | number | null; c?: string | null }
type Evento = { currentTarget?: EventTarget | null; target?: EventTarget | null; clientX: number; clientY: number; pointerType?: string }

const tip = document.getElementById('tip') as HTMLElement
let tipOwner: EventTarget | null = null
let tipOff: (() => void) | null = null

export function showTip(ev: Evento, title: string | null, rows: LinhaDaDica[], total?: number | null, off?: (() => void) | null): void {
  if (tipOff && tipOff !== off) tipOff()
  tipOwner = ev.currentTarget || ev.target || null; tipOff = off || null
  tip.replaceChildren()
  if (title) tip.appendChild(h('div', {class:'t'}, title))
  for (const r of rows) {
    tip.appendChild(h('div', {class:'r'},
      r.c ? h('span', {class:'k', style:'background:' + r.c}) : null,
      r.v != null ? h('b', null, typeof r.v === 'number' ? nfmt(r.v) : r.v) : null,
      h('span', null, r.l)))
  }
  if (total != null) tip.appendChild(h('div', {class:'tot'}, 'Total: ' + nfmt(total)))
  tip.hidden = false
  moveTip(ev)
}

export function moveTip(ev: Evento): void {
  const pad = 14, r = tip.getBoundingClientRect()
  let x = ev.clientX + pad, y = ev.clientY + pad
  if (ev.pointerType === 'touch') {          // acima do dedo, centrado
    x = ev.clientX - r.width / 2; y = ev.clientY - r.height - 24
    if (y < 8) y = ev.clientY + 28
  }
  if (x + r.width > innerWidth - 8) x = ev.pointerType === 'touch' ? innerWidth - 8 - r.width : ev.clientX - r.width - pad
  if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px'
}

export function hideTip(): void {
  tip.hidden = true; tipOwner = null
  if (tipOff) { const f = tipOff; tipOff = null; f() }
}

export function leaveTip(ev?: { pointerType?: string } | null): void { if (!ev || ev.pointerType !== 'touch') hideTip() }

/** o tooltip aberto agora é deste elemento? */
export function tipEDe(el: EventTarget | null | undefined): boolean { return !!el && tipOwner === el }

document.addEventListener('pointerdown', ev => { if (!tip.hidden && ev.target !== tipOwner) hideTip() }, true)
addEventListener('scroll', () => { if (!tip.hidden) hideTip() }, {passive:true, capture:true})
