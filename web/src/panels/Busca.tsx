// Busca do mapa na lateral (combobox): até 8 docs mais centrais (PageRank) que casam com todas as palavras. Setas
// marcam e acendem o doc no mapa, Enter (ou clique) leva o doc à tela, Esc fecha. Levar à tela (desfazer o que o
// esconde, selecionar e centralizar) é de app/abaGrafo.ts e chega como `revelar`.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { kindL, type NoG } from '../graph/modelo'
import { G, gHover, setHover } from '../graph/motor'
import { cosRequest } from '../graph/universo'
import { debounce, fold } from '../lib/texto'
import { CorDoNo } from './PainelDoNo'

interface Estado { res: NoG[]; vazio: boolean; k: number; aberta: boolean }

function acende(n: NoG | null): void { if (gHover !== n) { setHover(n); cosRequest() } }

export function BuscaDoMapa({ revelar }: { revelar: (n: NoG) => void }) {
  const inp = useRef<HTMLInputElement>(null)
  const [st, setSt] = useState<Estado>({ res: [], vazio: false, k: -1, aberta: false })
  const atual = useRef(st); atual.current = st
  const desenha = () => {
    const words = fold(inp.current!.value).split(/\s+/).filter(Boolean)
    const res = words.length && G ? G.byPr.filter(n => words.every(w => n._hay.includes(w))).slice(0, 8) : []
    setSt({ res, vazio: words.length > 0 && !res.length, k: -1, aberta: words.length > 0 })
    if (!gHover || !res.includes(gHover)) acende(null)
  }
  const tarde = useMemo(() => debounce(desenha, 100), [])   // desenha só lê refs e o estado do motor: criar uma vez basta
  const fecha = () => setSt(s => ({ ...s, aberta: false }))
  const marca = (k: number) => { setSt(s => ({ ...s, k })); acende(atual.current.res[k] || null) }
  const escolhe = (n: NoG) => { fecha(); setHover(null); revelar(n) }
  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    const { res, k, aberta } = atual.current
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!res.length) return
      e.preventDefault()
      marca((k + (e.key === 'ArrowDown' ? 1 : res.length - 1) + (k < 0 && e.key === 'ArrowUp' ? 1 : 0)) % res.length)
    } else if (e.key === 'Enter') {
      const n = res[Math.max(0, k)]
      if (n) { e.preventDefault(); escolhe(n) }
    } else if (e.key === 'Escape' && aberta) { e.preventDefault(); fecha(); acende(null) }
  }
  return <>
    <input ref={inp} type="search" placeholder="Buscar doc no mapa…" aria-label="Buscar doc no mapa" role="combobox" aria-controls="fres"
      aria-expanded={st.aberta} aria-autocomplete="list" autoComplete="off" onChange={tarde} onKeyDown={teclas}
      onFocus={() => { if (inp.current!.value.trim()) desenha() }}
      onBlur={() => setTimeout(() => { fecha(); if (gHover && atual.current.res.includes(gHover)) acende(null) }, 120)} />
    <ul className="fres" id="fres" role="listbox" aria-label="Docs encontrados" hidden={!st.aberta}>
      {st.vazio ? <li className="vazio">Nenhum doc com esse nome</li> : st.res.map((n, j) => (
        <li key={n.id} role="option" aria-selected={String(j === st.k) as 'true' | 'false'} onMouseEnter={() => marca(j)}
          onMouseDown={e => { e.preventDefault(); escolhe(n) }}>
          <CorDoNo n={n} /><span className="t" title={n.id}>{n.lab}</span><span className="m">{kindL(n)}</span>
        </li>
      ))}
    </ul>
  </>
}
