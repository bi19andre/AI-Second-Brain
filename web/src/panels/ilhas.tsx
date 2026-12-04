// Ilhas React que o legado monta nos seus contêineres (etapa 4e): cada uma devolve a função que redesenha com os
// dados atuais. O estado dos filtros fica no componente e sobrevive aos redesenhos.
import { Adrs, type PropsAdrs } from './Adrs'
import { montarIlha } from './comum'
import { LinhaDoTempo, type PropsLinha } from './Linha'
import { Notas, type PropsNotas } from './Notas'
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
