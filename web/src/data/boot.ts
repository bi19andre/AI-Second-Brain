// A carga que o Python embute na página (<script id="dados">): lida uma vez, ao carregar.
import type { Boot } from '../contract/schema'

export const BOOT: Boot = JSON.parse(document.getElementById('dados')!.textContent!)

/** servida pelo servidor local (não aberta como arquivo): dá para pedir /data.json e trocar de projeto */
export const SERVIDO = BOOT.modo === 'ao-vivo' && /^https?:$/.test(location.protocol)
/** ao vivo de verdade: servida e com SSE no navegador */
export const LIVE = SERVIDO && typeof EventSource === 'function'
