// Ilhas React que o legado monta nos seus contêineres (etapa 4e): cada uma devolve a função que redesenha com os
// dados atuais. O estado dos filtros fica no componente e sobrevive aos redesenhos.
import { Adrs, type PropsAdrs } from './Adrs'
import { BuscaDoMapa } from './Busca'
import { montarIlha } from './comum'
import { LinhaDoTempo, type PropsLinha } from './Linha'
import { Notas, type PropsNotas } from './Notas'
import { Configuracoes, type AcoesDasConfiguracoes } from './Configuracoes'
import { BarraDeIsolamento, FerramentasDoMapa, type AcoesDasFerramentas } from './Ferramentas'
import { Legenda, type AcoesDaLegenda } from './Legenda'
import { PainelDoNo, type AcoesDoNo } from './PainelDoNo'
import type { NoG } from '../graph/modelo'
import { Specs, type PropsSpecs } from './Specs'

export function ilhaDeNotas(host: Element): (p: PropsNotas) => void {
  const ilha = montarIlha(host)
  return p => ilha.render(<Notas {...p} />)
}

export function ilhaDeAdrs(host: Element): (p: PropsAdrs) => void {
  const ilha = montarIlha(host)
  return p => ilha.render(<Adrs {...p} />)
}

export function ilhaDeLinha(host: Element): (p: PropsLinha) => void {
  const ilha = montarIlha(host)
  return p => ilha.render(<LinhaDoTempo {...p} />)
}

export function ilhaDeSpecs(host: Element): (p: PropsSpecs) => void {
  const ilha = montarIlha(host)
  return p => ilha.render(<Specs {...p} />)
}

export function ilhaDoNo(host: Element): (n: NoG | null, acoes: AcoesDoNo) => void {
  const ilha = montarIlha(host)
  return (n, acoes) => ilha.render(<PainelDoNo n={n} acoes={acoes} />)
}

/** legenda lateral: redesenhar = chamar de novo (os dados vêm do motor) */
export function ilhaDaLegenda(host: Element): (acoes: AcoesDaLegenda) => void {
  const ilha = montarIlha(host)
  return acoes => ilha.render(<Legenda acoes={acoes} />)
}
/** caixa Configurações do mapa (#g-config) */
export function ilhaDasConfiguracoes(host: Element): (acoes: AcoesDasConfiguracoes) => void {
  const ilha = montarIlha(host)
  return acoes => ilha.render(<Configuracoes acoes={acoes} />)
}

/** ferramentas sobre o mapa (div.gtools) e a barra de isolamento (div.giso) */
export function ilhaDasFerramentas(host: Element): (acoes: AcoesDasFerramentas) => void {
  const ilha = montarIlha(host)
  return acoes => ilha.render(<FerramentasDoMapa acoes={acoes} />)
}
export function ilhaDoIsolamento(host: Element): (n: NoG, aoVivo: boolean, voltar: () => void) => void {
  const ilha = montarIlha(host)
  return (n, aoVivo, voltar) => ilha.render(<BarraDeIsolamento n={n} aoVivo={aoVivo} voltar={voltar} />)
}

/** busca do mapa na lateral (div.fbusca): monta uma vez */
export function ilhaDaBusca(host: Element): (revelar: (n: NoG) => void) => void {
  const ilha = montarIlha(host)
  return revelar => ilha.render(<BuscaDoMapa revelar={revelar} />)
}
