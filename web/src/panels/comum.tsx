// Peças dos painéis em React, com o mesmo DOM e as mesmas classes dos controles antigos (ui/controls.ts): o CSS do
// painel vale para os dois enquanto a migração não termina.
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { obsHref } from '../lib/obsidian'
import { debounce } from '../lib/texto'
import { icoNos } from '../ui/icons'
import { stm } from '../ui/status'
import type { Opcao } from '../ui/controls'

/** ilha React num contêiner do legado: render() desenha já (síncrono), como as funções antigas */
export interface Ilha { render(el: ReactNode): void; desmontar(): void }
export function montarIlha(host: Element): Ilha {
  let root: Root | null = null
  return {
    render(el) { if (!root) root = createRoot(host); const r = root; flushSync(() => r.render(el)) },
    desmontar() { if (root) root.unmount(); root = null },
  }
}

const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
/** ícone Lucide (o mesmo SVG do ico()) */
export function Icone({ nome, rotulo, classe }: { nome: string; rotulo?: string; classe?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
      className={'ico' + (classe ? ' ' + classe : '')} role={rotulo ? 'img' : undefined} aria-label={rotulo || undefined} aria-hidden={rotulo ? undefined : 'true'}>
      {icoNos(nome).map(([tag, at], i) => {
        const T = tag as 'path'
        return <T key={i} {...Object.fromEntries(Object.entries(at).map(([k, v]) => [camel(k), v]))} />
      })}
    </svg>
  )
}

/** grupo segmentado (um botão por opção, aria-pressed no escolhido) */
export function Seg<V extends string | number>({ rotulo, opcoes, valor, aoEscolher, dica }:
  { rotulo: string; opcoes: Opcao<V>[]; valor: V; aoEscolher: (v: V) => void; dica?: string }) {
  return (
    <div className="fgroup" title={dica}>
      <span className="flabel">{rotulo}</span>
      <div className="seg" role="group" aria-label={rotulo}>
        {opcoes.map(o => (
          <button key={String(o.v)} type="button" aria-pressed={String(o.v === valor) as 'true' | 'false'} onClick={() => aoEscolher(o.v)}>
            {o.i ? <Icone nome={o.i} /> : null}{o.l}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Selecao({ id, rotulo, opcoes, valor, aoMudar }: { id?: string; rotulo: string; opcoes: Opcao[]; valor: string; aoMudar: (v: string) => void }) {
  return (
    <select id={id} aria-label={rotulo} value={valor} onChange={e => aoMudar(e.target.value)}>
      {opcoes.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
    </select>
  )
}

/** busca: avisa 140 ms depois da última tecla (o campo não é controlado: a digitação não espera o painel) */
export function Busca({ dica, valor, aoBuscar }: { dica: string; valor: string; aoBuscar: (v: string) => void }) {
  const cb = useRef(aoBuscar)
  useEffect(() => { cb.current = aoBuscar })
  const avisa = useMemo(() => debounce((v: string) => cb.current(v), 140), [])
  return <input type="search" placeholder={dica} aria-label={dica} defaultValue={valor} onInput={e => avisa(e.currentTarget.value)} />
}

/** "Abrir no Obsidian" (some quando o arquivo não tem caminho no Obsidian) */
export function LinkObsidian({ rel, nome, comTexto }: { rel: string | null | undefined; nome?: string; comTexto?: boolean }) {
  const href = obsHref(rel)
  if (!href) return null
  return (
    <a className={'obs' + (comTexto ? ' txt' : '')} href={href} title="Abrir no Obsidian"
      aria-label={comTexto ? undefined : 'Abrir ' + (nome || rel) + ' no Obsidian'}>
      <Icone nome="external-link" />{comTexto ? 'Abrir no Obsidian' : null}
    </a>
  )
}

/** specs citadas: um botão por spec (abre a gaveta da spec), sem o sufixo de data no nome */
export function ChipsDeSpecs({ slugs, abrirSpec }: { slugs: string[] | null | undefined; abrirSpec: (slug: string, el: HTMLElement) => void }) {
  if (!slugs || !slugs.length) return <span className="dim">—</span>
  return (
    <div className="chips">
      {slugs.map(sl => (
        <button key={sl} type="button" className="chip" title={sl} onClick={e => abrirSpec(sl, e.currentTarget)}>
          {sl.replace(/-\d{4}-\d{2}(-\d{2})?$/, '')}
        </button>
      ))}
    </div>
  )
}

/** amostra da cor de um status ('sem-historico' hachurado, 'desconhecido' contorno tracejado) */
export function Amostra({ k, classe = 'dot' }: { k: string; classe?: string }) {
  if (k === 'sem-historico') return <span className={classe + ' hatch'} />
  if (k === 'desconhecido') return <span className={classe + ' outline'} />
  return <span className={classe} style={{ background: stm(k).c }} />
}

/** selo do status (bolinha + nome) */
export function Selo({ k }: { k: string }) {
  return <span className="badge" title={stm(k).l}><Amostra k={k} /><span className="bl">{stm(k).l}</span></span>
}

/** triângulo de alerta (spec parada) */
export function Alerta() { return <Icone nome="triangle-alert" classe="warnicon" /> }
