// DOM sem framework (até os painéis virarem React): todo texto entra por textContent/createTextNode, nunca
// innerHTML. h('div', {class:'x', onclick: fn}, filho, 'texto', [lista]).
const NS = 'http://www.w3.org/2000/svg'

export type Filho = Node | string | number | null | undefined | false | Filho[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Attrs = Record<string, any> | null | undefined

export function h(tag: string, attrs?: Attrs, ...filhos: Filho[]): HTMLElement {
  const el = document.createElement(tag)
  if (attrs) for (const k in attrs) {
    const v = attrs[k]
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k === 'text') el.textContent = v
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v)
    else el.setAttribute(k, v === true ? '' : v)
  }
  for (const c of filhos) add(el, c)
  return el
}

export function add(el: Node, c: Filho): void {
  if (c == null || c === false) return
  if (Array.isArray(c)) { c.forEach(x => add(el, x)); return }
  el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)))
}

export function sv(tag: string, attrs?: Record<string, string | number | null | undefined> | null): SVGElement {
  const el = document.createElementNS(NS, tag)
  if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, String(attrs[k]))
  return el
}
