// Indicador ao vivo × retrato: o mesmo no cabeçalho (o #live, que a aba Grafo leva para cima do mapa) e no topo da
// gaveta da spec. "Atualizado há X" enquanto a mudança é recente; depois "sem mudanças há X" (reconstrução que não
// mudou nada não gera versão, e o servidor segue conferindo). Dados novos piscam o fundo por 1,4 s.
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { LIVE } from '../data/boot'
import { conexao, ultimoAviso, ultimoContato, type Conexao } from '../data/aoVivo'
import { D } from '../data/status'
import { br } from '../lib/datas'
import { montarIlha } from './comum'

/** "há 12 s", "há 3 min", "há 2 h 5 min" */
export function agoTxt(iso: string, agora = Date.now()): string {
  const sec = Math.max(0, Math.round((agora - Date.parse(iso)) / 1000))
  if (!isFinite(sec)) return ''
  if (sec < 60) return 'há ' + sec + ' s'
  const m = Math.floor(sec / 60)
  if (m < 60) return 'há ' + m + ' min'
  const hh = Math.floor(m / 60)
  return 'há ' + hh + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '')
}

export interface EstadoAoVivo { cls: 'on' | 'off' | 'wait'; title: string; kids: ReactNode }
interface Fonte { aoVivo: boolean; gerado: string; conexao: Conexao; erro: string | null | undefined; contato: number; agora: number }

/** estado do indicador a partir do modo, da conexão e da hora dos dados */
export function estadoAoVivo(f: Fonte): EstadoAoVivo {
  const gen = f.gerado || ''
  const dia = br(gen.slice(0, 10)), quando = dia + ' ' + gen.slice(11, 19)
  if (!f.aoVivo) return {
    cls: 'off', title: 'Retrato (arquivo estático): os dados são de ' + dia + ' ' + gen.slice(11, 16) + '. Para o painel ao vivo, rode na raiz do repo: ./vault-panel.sh open',
    kids: <span>{'retrato de ' + dia + ' ' + gen.slice(11, 16) + ' — para ao vivo: '}<code>./vault-panel.sh open</code></span>,
  }
  if (f.conexao === 'ao-vivo') {
    const idade = (f.agora - Date.parse(gen)) / 1000
    const contato = f.contato ? Math.max(0, Math.round((f.agora - f.contato) / 1000)) : null
    const txt = f.erro ? 'ao vivo · falha ao atualizar' : 'ao vivo · ' + (idade < 60 ? 'atualizado ' : 'sem mudanças ') + agoTxt(gen, f.agora)
    return {
      cls: f.erro ? 'wait' : 'on',
      title: (f.erro ? 'A última reconstrução falhou (' + f.erro + ') — o painel mostra os dados anteriores; veja ./vault-panel.sh status. ' : '') +
        'Última mudança nos dados: ' + quando + '. O servidor local confere o vault a cada 2 s (varredura completa a cada 60 s)' +
        (contato != null ? '; último contato há ' + contato + ' s.' : '.'),
      kids: <span>{txt}</span>,
    }
  }
  return { cls: 'wait', title: 'Sem contato com o servidor local; tentando de novo. Para subir: ./vault-panel.sh start',
    kids: <span>{f.conexao === 'conectando' ? 'conectando…' : 'reconectando…'}</span> }
}
const estadoAtual = () => estadoAoVivo({ aoVivo: LIVE, gerado: D.gerado_em || '', conexao, erro: ultimoAviso && ultimoAviso.status_erro,
  contato: ultimoContato, agora: Date.now() })

const ouvintes = new Set<() => void>()
let piscando: ReturnType<typeof setTimeout> | null = null
/** algo do ao vivo mudou (conexão, dados, o relógio): redesenha os indicadores */
export function avisarAoVivo(): void { ouvintes.forEach(f => f()) }
/** dados novos: o fundo pisca por 1,4 s */
export function piscarAoVivo(): void {
  if (piscando) clearTimeout(piscando)
  piscando = setTimeout(() => { piscando = null; avisarAoVivo() }, 1400)
  avisarAoVivo()
}
function useAoVivo(): EstadoAoVivo & { flash: boolean } {
  const [, set] = useState(0)
  useEffect(() => { const f = () => set(v => v + 1); ouvintes.add(f); return () => { ouvintes.delete(f) } }, [])
  return { ...estadoAtual(), flash: !!piscando }
}

/** o indicador como elemento próprio (topo da gaveta) */
export function IndicadorAoVivo() {
  const st = useAoVivo()
  return <span className={'live ' + st.cls + (st.flash ? ' flash' : '')} title={st.title} aria-live="off"><span className="ld" aria-hidden="true" />{st.kids}</span>
}
/** o indicador num elemento que já existe (o #live do cabeçalho): classe e dica no próprio elemento */
function IndicadorNoHost({ host }: { host: HTMLElement }) {
  const st = useAoVivo()
  useLayoutEffect(() => { host.className = 'live ' + st.cls + (st.flash ? ' flash' : ''); host.title = st.title })
  return <><span className="ld" aria-hidden="true" />{st.kids}</>
}
export function montarIndicadorAoVivo(host: HTMLElement): void { montarIlha(host).render(<IndicadorNoHost host={host} />) }
