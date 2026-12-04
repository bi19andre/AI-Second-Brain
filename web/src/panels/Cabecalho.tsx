// Cabeçalho e rodapé da página: o título é o seletor de projeto (ao vivo: specs, ADRs e anotações do projeto
// escolhido; o grafo segue o vault inteiro), a linha de resumo e o rodapé com a geração, as fontes e como rodar.
// Redesenhar = chamar de novo com os dados novos. A altura do cabeçalho fixo vai para --hdr-h (os saltos por
// scrollIntoView param abaixo dele); 0 quando ele não gruda (celular).
import { useEffect, useState } from 'react'
import { SERVIDO } from '../data/boot'
import { BASE_PROJ } from '../data/projeto'
import { D } from '../data/status'
import { br } from '../lib/datas'
import { nfmt, plural } from '../lib/texto'
import { montarIlha } from './comum'

function SeletorDeProjeto({ aoTrocar }: { aoTrocar: (p: string) => void }) {
  const lista = D.projetos && D.projetos.length ? D.projetos : [D.projeto || ''], cur = D.projeto || BASE_PROJ
  const [escolha, setEscolha] = useState(cur)   // a escolha fica no seletor enquanto os dados do projeto chegam
  useEffect(() => { setEscolha(cur); document.title = 'Andamento do ' + cur }, [cur])
  return <><span>Andamento do</span>{' '}
    <select id="proj" aria-label="Projeto" value={escolha} disabled={!SERVIDO || lista.length < 2}
      onChange={e => { setEscolha(e.target.value); aoTrocar(e.target.value) }}>
      {lista.map(p => <option key={p} value={p}>{p}</option>)}
    </select></>
}

const quando = (gen: string) => br(gen.slice(0, 10)) + ' às ' + gen.slice(11, 16)
function Resumo() {
  const R = D.resumo
  return <>{nfmt(R.specs_abertas) + ' specs abertas · ' + nfmt(R.specs_arquivadas) + ' arquivadas · ' + nfmt(R.adrs_total) + ' ADRs · ' +
    plural(R.notas_total, 'anotação', 'anotações') + (R.notas_pendencias ? ' (+' + plural(R.notas_pendencias, 'marcador', 'marcadores') + ' de pendências)' : '') +
    ' — gerado em ' + quando(D.gerado_em || '')}</>
}

function Rodape() {
  const R = D.resumo, gen = D.gerado_em || '', F = D.fontes
  return <>
    <p>{'Gerado em ' + quando(gen) + ' (' + D.fuso + ') em ' + String(D.tempo_s).replace('.', ',') + ' s' + (D.com_historico ? '' : ' · sem histórico git (modo --no-history)') + '.'}</p>
    {R.git_erros && R.git_erros.length ? <p><b>Atenção: </b>{R.git_erros.length + ' chamada(s) ao git falharam e o histórico está incompleto (' +
      R.git_erros.slice(0, 3).join(' · ') + ').'}</p> : null}
    <p>Fontes: <code>{F.vault}</code> (01_Specs, 00_Context/_INDEX.md, 02_Memory/ADR-*, 02_Memory/_inbox, 04_Anotações)
      {D.com_historico ? <> · histórico das specs: <code>{F.historico_specs}</code> e <code>{F.historico_vault}</code> · notas já consolidadas: <code>{F.inbox_git}</code></>
        : ' · sem histórico git (só o projeto principal tem a cópia do vault no repo)'}
      {' · grafo: '}<code>vault_graph.py</code>.</p>
    <p>Ao vivo: <code>./vault-panel.sh open</code> (servidor local em 127.0.0.1, atualiza sozinho). Retrato: <code>python3 vault_status.py</code> na
      raiz de <code>{F.repo}</code> (<code>--no-history</code> e <code>--no-graph</code> = modos rápidos; <code>--json CAMINHO</code> exporta o modelo de dados).</p>
  </>
}

/** altura do cabeçalho fixo → --hdr-h */
export function medirCabecalho(): void {
  const hdr = document.querySelector<HTMLElement>('header.top')
  if (!hdr) return
  const sticky = getComputedStyle(hdr).position === 'sticky'
  document.documentElement.style.setProperty('--hdr-h', (sticky ? Math.ceil(hdr.getBoundingClientRect().height) : 0) + 'px')
}

/** monta título, resumo e rodapé; devolve o redesenho (dados novos) */
export function montarCabecalho(aoTrocarProjeto: (p: string) => void): () => void {
  const titulo = montarIlha(document.querySelector('h1.ptitle')!), resumo = montarIlha(document.getElementById('lead')!)
  const rodape = montarIlha(document.getElementById('foot')!)
  const hdr = document.querySelector('header.top')
  if (hdr && typeof ResizeObserver === 'function') new ResizeObserver(medirCabecalho).observe(hdr)
  return () => {
    titulo.render(<SeletorDeProjeto aoTrocar={aoTrocarProjeto} />)
    resumo.render(<Resumo />)
    rodape.render(<Rodape />)
  }
}
