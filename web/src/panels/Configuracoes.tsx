// Caixa "Configurações" sobre o mapa (como a do Obsidian): Filtros, Tela (vista, aparência, rótulos, tamanhos,
// luz e movimento, soltar os fixados), Camadas e Círculos (traço, espessura, opacidades e a grade de cores de cada
// anel) e Forças da simulação. Cada escolha vale na hora e fica salva. O contêiner (#g-config) e quem o abre e
// fecha são de app/abaGrafo.ts; minimizar, trocar a vista e soltar os fixados chegam por um objeto de ações.
import { Fragment, useLayoutEffect, useState, type ReactNode } from 'react'
import type { ForceLink, ForceManyBody, ForceX, ForceY } from 'd3-force'
import { pjCor, pjNome } from '../graph/cores'
import {
  ANEL, ANEL_K, ANEL_PADRAO, CAMADAS, CAM_COR, CIR, CIR_COR, CIR_K, CIR_PADRAO, FIS_K, FIS_PADRAO, GF, REP_K,
  camCorSave, cirCorSave, gEmCamadas,
} from '../graph/config'
import { pinConta } from '../graph/fixados'
import { gCentroStr, linkStr } from '../graph/forcas'
import type { LigacaoG, NoG } from '../graph/modelo'
import { G, gKick, gSim, gVN } from '../graph/motor'
import { LUZ, MOV, cosPalette, cosRequest, recentrar, setLuz, setMov } from '../graph/universo'
import { prefSet } from '../lib/prefs'
import { debounce, plural } from '../lib/texto'
import { Icone, Seg } from './comum'
import { FiltrosDoMapa, type AcoesDaLegenda } from './Legenda'

export interface AcoesDasConfiguracoes {
  minimizar: () => void
  /** troca a vista (livre, camadas, projetos): forças da vista, recentrar e reaplicar o recorte */
  vista: (v: string) => void
  soltarFixados: () => void
  filtros: AcoesDaLegenda
}

const guarda = (k: string, v: string | number) => { try { localStorage.setItem(k, String(v)) } catch { /* sem armazenamento */ } }
const num = (d: number) => (v: number) => v.toFixed(d).replace('.', ',')
const x2 = num(2), pct = (v: number) => Math.round(v * 100) + '%'

/** linha de régua: rótulo, range e o valor escrito (classe gfrow nas forças, tlrow na tela e nos anéis) */
function Regua({ classe, rotulo, dica, min, max, passo, valor, fmt, aoMudar, oculta }: {
  classe: string; rotulo: string; dica: string; min: number; max: number; passo: number; valor: number
  fmt: (v: number) => string; aoMudar: (v: number) => void; oculta?: boolean
}) {
  return (
    <label className={classe} title={dica} hidden={oculta}><span>{rotulo}</span>
      <input type="range" min={String(min)} max={String(max)} step={String(passo)} value={String(valor)} aria-label={rotulo}
        aria-valuetext={fmt(valor)} onChange={e => aoMudar(+e.target.value)} />
      <output className="gfval">{fmt(valor)}</output>
    </label>
  )
}

/* "Soltar fixados" some ao ser clicado: o foco vai para a régua de cima (Movimento) em vez de cair no body */
let focoAoSoltar: Element | null = null
function Tela({ a, redesenha }: { a: AcoesDasConfiguracoes; redesenha: () => void }) {
  const muda = (f: () => void) => { f(); cosRequest(); redesenha() }
  const fix = pinConta(G)
  const r = (rotulo: string, dica: string, min: number, max: number, passo: number, valor: number, fmt: (v: number) => string, on: (v: number) => void) =>
    <Regua classe="tlrow" rotulo={rotulo} dica={dica} min={min} max={max} passo={passo} valor={valor} fmt={fmt} aoMudar={on} />
  return (
    <section className="gfsec" aria-label="Tela"><h3>Tela</h3>
      <div className="tlgrid">
        <Seg rotulo="Vista" opcoes={[{ v: 'livre', l: 'Livre' }, { v: 'camadas', l: 'Camadas' }, { v: 'projetos', l: 'Projetos' }]} valor={GF.vista}
          aoEscolher={v => { a.vista(v); redesenha() }} />
        <Seg rotulo="Aparência" opcoes={[{ v: 'estrelas', l: 'Estrelas' }, { v: 'pontos', l: 'Pontos' }]} valor={GF.apar}
          aoEscolher={v => muda(() => { GF.apar = v; guarda('vault-panel:aparencia', v) })} />
        <Seg rotulo="Rótulos" opcoes={[{ v: 'nenhum', l: 'Sem' }, { v: 'foco', l: 'No foco' }, { v: 'principais', l: 'Principais' }]} valor={GF.rot}
          aoEscolher={v => muda(() => { GF.rot = v; guarda('vault-panel:rotulos', v) })} />
        {r('Tamanho dos nós', 'Multiplica o tamanho de cada nó (em Pontos, o tamanho segue o número de ligações, como no Obsidian)',
          0.3, 4, 0.05, GF.tam, x2, v => muda(() => { GF.tam = v; guarda('vault-panel:tamanho-nos', v) }))}
        {r('Tamanho dos rótulos', 'Tamanho do texto dos nomes no mapa', 8, 20, 1, GF.rotTam, v => v + ' px',
          v => muda(() => { GF.rotTam = v; guarda('vault-panel:rotulos-tam', v) }))}
        {r('Grossura dos links', 'Espessura das ligações no estado normal (as do doc sob o ponteiro ou selecionado não mudam)', 0.2, 5, 0.05, GF.gross, x2,
          v => muda(() => { GF.gross = v; guarda('vault-panel:grossura-links', v) }))}
        {r('Luminosidade', 'Brilho das estrelas, dos filamentos e do fundo', 0.2, 2, 0.01, LUZ, pct,
          v => { setLuz(v); prefSet('vault-panel:luz', Math.round(v * 100)); redesenha() })}
        {r('Movimento', 'Velocidade do giro, do balanço, da respiração e da cintilação (0 % = parado)', 0, 2, 0.01, MOV, pct,
          v => { setMov(v); prefSet('vault-panel:mov', Math.round(v * 100)); redesenha() })}
      </div>
      <button type="button" className="btn tlpin" hidden={!fix} onClick={e => { focoAoSoltar = e.currentTarget.closest('section'); a.soltarFixados() }}>
        <Icone nome="rotate-ccw" /><span>{'Soltar ' + plural(fix, 'nó fixado', 'nós fixados')}</span></button>
    </section>
  )
}

interface CoresDoAnel { anel: Record<string | number, string | null>; fundo: Record<string | number, string | null>; off: Record<string | number, boolean> }
interface ItemDeCor { key: string | number; l: string; anel: string; fundo: string }

/* grade de cores (anéis ou círculos): nome, cor da borda, cor do fundo e olho do fundo; sem escolha, a amostra mostra
   o padrão (contorno tracejado = automático) */
function GradeDeCores({ rotulo, itens, COR, salva, redesenha }: { rotulo: string; itens: ItemDeCor[]; COR: CoresDoAnel; salva: () => void; redesenha: () => void }) {
  const cor = (it: ItemDeCor, tipo: 'anel' | 'fundo', auto: string, nome: string) => {
    const k = it.key, esc = COR[tipo][k]
    return <input type="color" className={'lgcor' + (esc ? '' : ' auto') + (tipo === 'fundo' && COR.off[k] ? ' off' : '')} value={esc || auto}
      title={esc ? 'Trocar a cor ' + nome + ' de ' + it.l : 'Cor ' + nome + ' de ' + it.l + ' (padrão) — clique para escolher outra'}
      aria-label={'Cor ' + nome + ' de ' + it.l} onChange={e => { COR[tipo][k] = e.target.value; salva(); cosRequest(); redesenha() }} />
  }
  return (
    <div className="camcores" role="group" aria-label={rotulo}>
      <span /><span className="cab">Borda</span><span className="cab">Fundo</span><span />
      {itens.map(it => {
        const on = !COR.off[it.key]
        return <Fragment key={it.key}>
          <span className="nm" title={it.l}>{it.l}</span>
          {cor(it, 'anel', it.anel, 'da borda')}
          {cor(it, 'fundo', it.fundo, 'do fundo')}
          <button type="button" className="lgeye" aria-pressed={String(on) as 'true' | 'false'} aria-label={'Fundo de ' + it.l}
            title={on ? 'Esconder o fundo de ' + it.l : 'Mostrar o fundo de ' + it.l}
            onClick={() => { COR.off[it.key] = on; salva(); cosRequest(); redesenha() }}><Icone nome={on ? 'eye' : 'eye-off'} /></button>
        </Fragment>
      })}
    </div>
  )
}

type Aparencia = typeof ANEL
interface Anel {
  titulo: string; A: Aparencia; PAD: Aparencia; K: typeof ANEL_K; visivel: boolean
  rot: { esp: [string, string]; op: [string, string]; fundo: [string, string] }
  dicaPadrao: string; limpa: () => void; grade: ReactNode
}
function Aneis({ o, redesenha }: { o: Anel; redesenha: () => void }) {
  const A = o.A, salva = (k: keyof typeof ANEL_K, v: string | number) => prefSet('vault-panel:' + o.K[k], v)
  const muda = (f: () => void) => { f(); cosRequest(); redesenha() }
  const r = (rot: [string, string], min: number, max: number, passo: number, valor: number, fmt: (v: number) => string, on: (v: number) => void) =>
    <Regua classe="tlrow" rotulo={rot[0]} dica={rot[1]} min={min} max={max} passo={passo} valor={valor} fmt={fmt} aoMudar={on} />
  return (
    <section className="gfsec" aria-label={o.titulo} hidden={!o.visivel}><h3>{o.titulo}</h3>
      <div className="tlgrid">
        <Seg rotulo="Traço" opcoes={[{ v: 'tracejado', l: 'Traços' }, { v: 'pontilhado', l: 'Pontos' }, { v: 'continuo', l: 'Linha' }, { v: 'nenhum', l: 'Sem' }]}
          valor={A.traco} aoEscolher={v => muda(() => { A.traco = v; salva('traco', v) })} />
      </div>
      <div className="tlgrid">
        {r(o.rot.esp, 0.5, 4, 0.25, A.esp, x2, v => muda(() => { A.esp = v; salva('esp', v) }))}
        {r(o.rot.op, 0.1, 1, 0.05, A.op, pct, v => muda(() => { A.op = v; salva('op', v) }))}
        {r(o.rot.fundo, 0, 0.6, 0.01, A.fundo, pct, v => muda(() => { A.fundo = v; salva('fundo', v) }))}
      </div>
      {o.grade}
      <button type="button" className="btn gfreset" title={o.dicaPadrao} onClick={() => {
        Object.assign(A, o.PAD)
        Object.values(o.K).forEach(k => { try { localStorage.removeItem('vault-panel:' + k) } catch { /* sem armazenamento */ } })
        o.limpa(); cosRequest(); redesenha()
      }}><Icone nome="rotate-ccw" />Padrão</button>
    </section>
  )
}

/** projetos visíveis no recorte, do maior para o menor */
function projetosVisiveis(): string[] {
  const cnt = new Map<string, number>()
  for (const n of gVN) if (n.projeto) cnt.set(n.projeto, (cnt.get(n.projeto) || 0) + 1)
  return [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(e => e[0])
}

/* força/distância dos links: reacomoda sem reenquadrar (o reenquadramento devolvia o grafo ao mesmo tamanho e a
   mudança sumia) */
const reacomoda = debounce(() => {
  if (!gSim) return
  ;(gSim.force('link') as ForceLink<NoG, LigacaoG>).distance(GF.ld).strength(linkStr)
  ;(gSim.force('charge') as ForceManyBody<NoG>).strength(-GF.rep * REP_K)
  ;(gSim.force('x') as ForceX<NoG>).strength(gCentroStr()); (gSim.force('y') as ForceY<NoG>).strength(gCentroStr())
  recentrar(); cosRequest()
  gKick(0.5)
}, 120)
type Fis = keyof typeof FIS_PADRAO

function Forcas({ redesenha }: { redesenha: () => void }) {
  const muda = (k: Fis, v: number) => { GF[k] = v; guarda(FIS_K[k], v); reacomoda(); redesenha() }
  const r = (k: Fis, rotulo: string, dica: string, min: number, max: number, passo: number, fmt: (v: number) => string, oculta?: boolean) =>
    <Regua classe="gfrow" rotulo={rotulo} dica={dica} min={min} max={max} passo={passo} valor={GF[k]} fmt={fmt} aoMudar={v => muda(k, v)} oculta={oculta} />
  return (
    <section className="gfsec" aria-label="Forças"><h3>Forças</h3>
      <div className="gfgrid">
        {r('cent', 'Força central', 'Puxa tudo para o centro: contra a repulsão, forma o disco de densidade uniforme do Obsidian', 0, 1, 0.01, num(2))}
        {r('lf', 'Força dos links', 'Quanto cada ligação puxa os dois docs um para o outro (0 = solta)', 0, 1, 0.01, num(2))}
        {r('ld', 'Distância dos links', 'Comprimento de repouso de cada ligação', 30, 500, 1, num(0))}
        {r('rep', 'Força de repulsão', 'Quanto cada doc empurra os outros: alta espalha o mapa por igual e forma os cachos em volta dos hubs', 0, 20, 0.5, num(1))}
        {/* nas camadas cada doc tem o raio do seu anel: a separação não vale */}
        {r('sep', 'Separação dos projetos', 'Afasta os projetos uns dos outros no mesmo mapa. Vista Livre: repulsão a mais entre docs de projetos diferentes (0 = todos no mesmo disco). Vista Projetos: folga entre os círculos', 0, 5, 0.1, num(1), gEmCamadas())}
      </div>
      <button type="button" className="btn gfreset" title="Volta as forças aos valores do grafo do Obsidian (separação dos projetos desligada)" onClick={() => {
        Object.assign(GF, FIS_PADRAO)
        ;(Object.keys(FIS_PADRAO) as Fis[]).forEach(k => guarda(FIS_K[k], FIS_PADRAO[k]))
        reacomoda(); redesenha()
      }}><Icone nome="rotate-ccw" />Padrão</button>
    </section>
  )
}

export function Configuracoes({ acoes: a }: { acoes: AcoesDasConfiguracoes }) {
  const [, set] = useState(0)
  const redesenha = () => set(v => v + 1)
  const P = cosPalette()
  useLayoutEffect(() => {
    if (!focoAoSoltar) return
    const sec = focoAoSoltar, b = sec.querySelector<HTMLElement>('.tlpin')
    if (b && !b.hidden) return
    focoAoSoltar = null
    sec.querySelector<HTMLElement>('input[aria-label="Movimento"]')?.focus({ preventScroll: true })
  })
  return <>
    <div className="gfhead"><h2>Configurações</h2>
      <button type="button" className="btn ic" title="Minimizar" aria-label="Minimizar as configurações" onClick={a.minimizar}><Icone nome="minus" /></button></div>
    <div><FiltrosDoMapa acoes={a.filtros} /></div>
    <Tela a={a} redesenha={redesenha} />
    <Aneis redesenha={redesenha} o={{
      titulo: 'Camadas', A: ANEL, PAD: ANEL_PADRAO, K: ANEL_K, visivel: GF.vista === 'camadas',
      rot: { esp: ['Espessura do anel', 'Grossura da borda de cada camada'], op: ['Opacidade do anel', 'Quanto a borda aparece sobre o mapa'],
        fundo: ['Fundo das camadas', 'Opacidade do fundo de cada camada (0 % = sem fundo)'] },
      dicaPadrao: 'Volta traço, espessura, opacidades e cores das camadas ao padrão',
      limpa: () => { for (let i = 0; i < 5; i++) { CAM_COR.anel[i] = null; CAM_COR.fundo[i] = null; CAM_COR.off[i] = false } },
      grade: <GradeDeCores rotulo="Cores de cada camada" COR={CAM_COR as unknown as CoresDoAnel} salva={camCorSave} redesenha={redesenha}
        itens={CAMADAS.map((c, k) => ({ key: k, l: c.l, anel: P.edgeFlat, fundo: P.cam[k] }))} />,
    }} />
    <Aneis redesenha={redesenha} o={{
      titulo: 'Círculos', A: CIR, PAD: CIR_PADRAO, K: CIR_K, visivel: GF.vista === 'projetos',
      rot: { esp: ['Espessura do círculo', 'Grossura da borda do círculo de cada projeto'], op: ['Opacidade do círculo', 'Quanto a borda aparece sobre o mapa'],
        fundo: ['Fundo dos círculos', 'Opacidade do fundo de cada círculo (0 % = sem fundo)'] },
      dicaPadrao: 'Volta traço, espessura, opacidades e cores dos círculos ao padrão',
      limpa: () => { for (const k of ['anel', 'fundo', 'off'] as const) for (const p of Object.keys(CIR_COR[k])) delete CIR_COR[k][p] },
      grade: <GradeDeCores rotulo="Cores do círculo de cada projeto" COR={CIR_COR} salva={cirCorSave} redesenha={redesenha}
        itens={projetosVisiveis().map(p => ({ key: p, l: pjNome(p), anel: pjCor(p), fundo: pjCor(p) }))} />,
    }} />
    <Forcas redesenha={redesenha} />
  </>
}
