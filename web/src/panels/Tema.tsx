// Menu de tema no pé da lateral: tema (Noite, Papel, Planta, Névoa, Grafite) e textura do fundo; cada tema guarda a
// sua textura. O <head> aplica a escolha salva antes de pintar (index.html); aqui só a troca. O menu fica aberto ao
// escolher (para comparar); Esc, Tab, clique fora ou o botão de novo fecham. Setas, Home e End andam pelos itens.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone, montarIlha } from './comum'

export const TEMAS = [{ id: 'escuro', nome: 'Noite' }, { id: 'claro', nome: 'Papel' }, { id: 'planta', nome: 'Planta' }, { id: 'nevoa', nome: 'Névoa' }, { id: 'grafite', nome: 'Grafite' }]
export const TEXTURAS = [{ id: 'quadriculado', nome: 'Quadriculado' }, { id: 'grade', nome: 'Grade' }, { id: 'pontos', nome: 'Pontos' },
  { id: 'diagonais', nome: 'Diagonais' }, { id: 'linho', nome: 'Linho' }, { id: 'granulado', nome: 'Granulado' }, { id: 'liso', nome: 'Liso' }]
/** textura de fábrica de cada tema */
const TEX_PADRAO: Record<string, string> = { escuro: 'liso', claro: 'quadriculado', planta: 'quadriculado', nevoa: 'pontos', grafite: 'liso' }

const raiz = document.documentElement
export function temaAtual(): string { return raiz.dataset.tema || 'escuro' }
function texturaDe(t: string): string {
  let x: string | null = null
  try { x = localStorage.getItem('vault-panel:textura:' + t) } catch { /* sem armazenamento */ }
  return TEXTURAS.some(o => o.id === x) ? x! : TEX_PADRAO[t]
}
function guarda(k: string, v: string): void { try { localStorage.setItem(k, v) } catch { /* sem armazenamento */ } }

function MenuDeTema({ menu, aoMudarTema }: { menu: HTMLElement; aoMudarTema: () => void }) {
  const [aberto, setAberto] = useState(false)
  const [tema, setTema] = useState(temaAtual)
  const [tex, setTex] = useState(() => raiz.dataset.textura || '')
  const botao = useRef<HTMLButtonElement>(null)
  const fecha = (foco: boolean) => { setAberto(false); if (foco) botao.current!.focus({ preventScroll: true }) }
  useLayoutEffect(() => {
    menu.hidden = !aberto
    if (aberto) (menu.querySelector<HTMLElement>('[aria-checked="true"]') || menu.querySelector<HTMLElement>('button'))!.focus({ preventScroll: true })
  }, [aberto, menu])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { const t = e.target as Node; if (!menu.contains(t) && !botao.current!.contains(t)) setAberto(false) }
    document.addEventListener('pointerdown', fora, true)
    return () => document.removeEventListener('pointerdown', fora, true)
  }, [aberto, menu])
  const aplicaTema = (id: string) => {
    if (id === 'escuro') delete raiz.dataset.tema; else raiz.dataset.tema = id
    const x = texturaDe(id); raiz.dataset.textura = x
    guarda('vault-panel:tema', id)
    setTema(id); setTex(x)
    aoMudarTema()
  }
  const aplicaTextura = (x: string) => { raiz.dataset.textura = x; guarda('vault-panel:textura:' + temaAtual(), x); setTex(x) }
  const teclas = (e: KeyboardEvent) => {
    const bs = [...menu.querySelectorAll<HTMLElement>('button')], i = bs.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); fecha(true) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus() }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); bs[e.key === 'Home' ? 0 : bs.length - 1].focus() }
  }
  const t = TEMAS.find(x => x.id === tema) || TEMAS[0], x = TEXTURAS.find(o => o.id === tex)
  const rotulo = 'Tema: ' + t.nome + (x ? ' · textura: ' + x.nome : '')
  const item = (k: string, o: { id: string; nome: string }, on: boolean, amostra: ReactNode, escolhe: (id: string) => void) =>
    <button key={o.id} type="button" role="menuitemradio" aria-checked={String(on) as 'true' | 'false'} data-k={k + ':' + o.id} onClick={() => escolhe(o.id)}>{amostra}{o.nome}</button>
  return <>
    <button type="button" id="tema-btn" ref={botao} aria-haspopup="menu" aria-expanded={aberto} aria-controls="tema-menu" title={rotulo} aria-label={rotulo}
      onClick={() => aberto ? fecha(true) : setAberto(true)}><Icone nome="palette" /><span>Tema</span></button>
    {aberto ? createPortal(<>
      <div className="tmgrp" role="group" aria-label="Tema" onKeyDown={teclas}><h3 aria-hidden="true">Tema</h3>
        {TEMAS.map(o => item('t', o, o.id === tema, <span className="tsw" data-t={o.id} aria-hidden="true" />, aplicaTema))}</div>
      <div className="tmgrp" role="group" aria-label="Textura" onKeyDown={teclas}><h3 aria-hidden="true">Textura</h3>
        {TEXTURAS.map(o => item('x', o, o.id === tex, <span className="txsw" data-x={o.id} aria-hidden="true" />, aplicaTextura))}</div>
    </>, menu) : null}
  </>
}

/** monta o botão (no lugar do #tema-btn) e o menu (#tema-menu); aoMudarTema redesenha o que pinta pelo tema */
export function montarMenuDeTema(aoMudarTema: () => void): void {
  const btn = document.getElementById('tema-btn')!, menu = document.getElementById('tema-menu')!
  montarIlha(btn.parentElement!).render(<MenuDeTema menu={menu} aoMudarTema={aoMudarTema} />)
}
