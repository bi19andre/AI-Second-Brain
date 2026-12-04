// Ferramentas sobre o mapa: recolher a lateral, zoom, enquadrar, reorganizar, a reserva das configurações (visível
// com a lateral recolhida ou em tela cheia) e a tela cheia; e a barra de isolamento (voltar, quem está isolado,
// saltos e copiar o recorte como pacote de contexto). O que é de app/abaGrafo.ts (abrir as configurações, voltar do
// isolamento) chega por um objeto de ações; tela cheia e lateral vêm de ui/tela.ts.
import { useEffect, useState } from 'react'
import { GF } from '../graph/config'
import { gIsoSet, type NoG } from '../graph/modelo'
import { G, ISO, RM, gApply, gKick, gZoomBy } from '../graph/motor'
import { cosFit, recentrar } from '../graph/universo'
import { copiarPacote } from '../lib/pacote'
import { prefSet } from '../lib/prefs'
import { nfmt } from '../lib/texto'
import { TELA, aoMudarTela, lateralRecolher, telaCheia } from '../ui/tela'
import { Icone, Seg } from './comum'

export interface AcoesDasFerramentas {
  /** abre ou fecha a caixa Configurações */
  configuracoes: () => void
  cfgAberta: () => boolean
}

export function FerramentasDoMapa({ acoes: a }: { acoes: AcoesDasFerramentas }) {
  const [, set] = useState(0)
  useEffect(() => aoMudarTela(() => set(v => v + 1)), [])
  const tLat = TELA.recolhida ? 'Mostrar a coluna lateral' : 'Recolher a coluna lateral'
  const tCheia = TELA.cheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia'
  return <>
    <button type="button" className="btn ic g-lateral" aria-controls="f-lateral" title={tLat} aria-label={tLat} aria-expanded={!TELA.recolhida}
      onClick={() => lateralRecolher(!TELA.recolhida)}><Icone nome={TELA.recolhida ? 'panel-left-open' : 'panel-left-close'} /></button>
    <span className="gsep" aria-hidden="true" />
    <button type="button" className="btn ic" title="Aproximar" aria-label="Aproximar" onClick={() => gZoomBy(1.4)}><Icone nome="plus" /></button>
    <button type="button" className="btn ic" title="Afastar" aria-label="Afastar" onClick={() => gZoomBy(1 / 1.4)}><Icone nome="minus" /></button>
    <button type="button" className="btn" onClick={cosFit}><Icone nome="scan" />Enquadrar</button>
    <button type="button" className="btn" title="Solta as forças de novo" onClick={() => gKick(0.6)}><Icone nome="shuffle" />Reorganizar</button>
    <button type="button" className="btn ic gcfg-reserva" aria-controls="g-config" aria-expanded={a.cfgAberta()} title="Configurações do grafo: filtros, tela e forças"
      aria-label="Configurações" onClick={a.configuracoes}><Icone nome="sliders-horizontal" /></button>
    <button type="button" className="btn ic" title={tCheia} aria-label={tCheia} aria-pressed={TELA.cheia} onClick={() => telaCheia(!TELA.cheia)}>
      <Icone nome={TELA.cheia ? 'minimize' : 'maximize'} /></button>
  </>
}

/* a barra some ao voltar do último isolamento: o foco vai para a 1ª ferramenta visível sobre o mapa (com a caixa
   Configurações aberta elas saem, e o foco vai para o minimizar dela) em vez de cair no body */
function focoForaDaBarra(barra: HTMLElement): void {
  const area = barra.parentElement
  if (!area) return
  const alvo = [...area.querySelectorAll<HTMLElement>('.gtools button, #g-config .gfhead .btn')].find(b => b.getClientRects().length)
  if (alvo) alvo.focus({ preventScroll: true })
}

const COPIAR = 'Copiar pacote'
/** barra de isolamento: n = o doc isolado (o último da pilha); voltar = desempilha */
export function BarraDeIsolamento({ n, aoVivo, voltar }: { n: NoG; aoVivo: boolean; voltar: () => void }) {
  const [copia, setCopia] = useState({ rotulo: COPIAR, dica: 'Copia o recorte (doc e relacionados até os saltos escolhidos) como pacote de contexto em markdown' })
  useEffect(() => {
    if (copia.rotulo === COPIAR || copia.rotulo === 'Copiando…') return
    const t = setTimeout(() => setCopia(c => ({ ...c, rotulo: COPIAR })), 2500)
    return () => clearTimeout(t)
  }, [copia])
  const q = gIsoSet(G!, n, GF.isoProf).size - 1, sx = GF.isoProf > 1 ? ' (até ' + GF.isoProf + ' saltos)' : ''
  const copiar = () => {
    const out = { set textContent(v: string | null) {
      const s = v || ''
      setCopia({ dica: s, rotulo: /^Copiado/.test(s) ? 'Copiado' : /^Não/.test(s) ? 'Falhou' : 'Copiando…' })
    } }
    copiarPacote(ISO[ISO.length - 1], GF.isoProf, out)
  }
  return <>
    <button type="button" className="btn primary" title={ISO.length > 1 ? 'Volta ao isolamento anterior' : 'Volta ao mapa inteiro'} onClick={e => {
      const barra = e.currentTarget.closest<HTMLElement>('.giso')
      voltar()
      if (barra && barra.hidden) focoForaDaBarra(barra)
    }}>
      <Icone nome="arrow-left" />Voltar</button>
    <span>Só <strong>{n.lab}</strong>{' e ' + nfmt(q) + (q === 1 ? ' relacionado' : ' relacionados') + sx}</span>
    <Seg rotulo="Saltos" dica="Até quantos saltos do doc entram no recorte (1 = só os ligados direto)" opcoes={[1, 2, 3].map(v => ({ v, l: String(v) }))}
      valor={GF.isoProf} aoEscolher={v => {
        GF.isoProf = v; prefSet('vault-panel:isolamento-saltos', v)
        recentrar()
        gApply(0.4, true); setTimeout(cosFit, RM ? 0 : 700)
      }} />
    <button type="button" className="btn" title={copia.dica} hidden={!aoVivo} onClick={copiar}><span>{copia.rotulo}</span></button>
  </>
}
