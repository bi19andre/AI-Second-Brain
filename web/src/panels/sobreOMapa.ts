// Peças pequenas sobre o mapa, em DOM puro (mudam a cada movimento do ponteiro, sem estado para o React): a dica
// de zoom que aparece e some, e o quadrado do canto onde se solta o nó para isolá-lo.
import { h } from '../ui/dom'
import { ico } from '../ui/icons'

/** dica de uso (Ctrl + rolagem ou dois dedos): mostrar() acende por 1,4 s */
export function criarDica(toque: boolean): { el: HTMLElement; mostrar: () => void } {
  const el = h('div', { class: 'ghint', 'aria-hidden': 'true' }, toque ? 'Use dois dedos para mover o mapa' : 'Ctrl + rolagem (ou pinça) para dar zoom')
  let t: ReturnType<typeof setTimeout> | undefined
  return { el, mostrar() { el.classList.add('show'); clearTimeout(t); t = setTimeout(() => el.classList.remove('show'), 1400) } }
}

/** quadrado do canto: estado '' some · 'on' = hover num nó (convite) · 'ativo' = arrastando; sobre() diz se o
    ponteiro (ou o toque) está dentro e acende o alvo */
export function criarAlvo(): { el: HTMLElement; estado: (st: string) => void; sobre: (src: MouseEvent | TouchEvent | null) => boolean } {
  const txt = h('span'), el = h('div', { class: 'gdrop', 'aria-hidden': 'true' }, ico('focus'), txt)
  return {
    el,
    estado(st) {
      el.classList.toggle('on', !!st); el.classList.toggle('ativo', st === 'ativo')
      if (st !== 'ativo') el.classList.remove('alvo')
      txt.textContent = st === 'ativo' ? 'Solte aqui para ver só este doc e os relacionados' : 'Arraste o nó até aqui para isolá-lo'
    },
    sobre(src) {
      if (!src) return false
      const p = 'changedTouches' in src ? src.changedTouches[0] : src
      if (!p) return false
      const r = el.getBoundingClientRect()
      const on = p.clientX >= r.left && p.clientX <= r.right && p.clientY >= r.top && p.clientY <= r.bottom
      el.classList.toggle('alvo', on)
      return on
    },
  }
}
