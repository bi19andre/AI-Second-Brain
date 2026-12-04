// Controles do painel: grupo segmentado, select e busca.
import { h } from './dom'
import { ico } from './icons'
import { debounce } from '../lib/texto'

export interface Opcao<V = string> { v: V; l: string; i?: string }

export function seg<V>(label: string, opts: Opcao<V>[], cur: V, onpick: (v: V) => void): HTMLElement {
  const g = h('div', {class:'fgroup'}, h('span', {class:'flabel'}, label))
  const box = h('div', {class:'seg', role:'group', 'aria-label':label})
  opts.forEach(o => {
    const b = h('button', {type:'button', 'aria-pressed': String(o.v === cur)}, o.i ? ico(o.i) : null, o.l)
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach(bb => bb.setAttribute('aria-pressed', String(bb === b)))
      onpick(o.v)
    })
    box.appendChild(b)
  })
  g.appendChild(box)
  return g
}

export function selectEl(label: string, opts: Opcao[], cur: string, onchange: (v: string) => void): HTMLSelectElement {
  const s = h('select', {'aria-label':label, onchange: (e: Event) => onchange((e.target as HTMLSelectElement).value)}) as HTMLSelectElement
  for (const o of opts) { const op = h('option', {value:o.v}, o.l) as HTMLOptionElement; if (o.v === cur) op.selected = true; s.appendChild(op) }
  return s
}

export function searchEl(ph: string, cur: string, oninput: (v: string) => void): HTMLInputElement {
  const i = h('input', {type:'search', placeholder:ph, 'aria-label':ph, value:cur}) as HTMLInputElement
  i.addEventListener('input', debounce(() => oninput(i.value), 140))
  return i
}
