// Ilhas React que o legado monta nos seus contêineres (etapa 4e): cada uma devolve a função que redesenha com os
// dados atuais. O estado dos filtros fica no componente e sobrevive aos redesenhos.
import { montarIlha } from './comum'
import { Notas, type PropsNotas } from './Notas'

export function ilhaDeNotas(host: Element): (p: PropsNotas) => void {
  const ilha = montarIlha(host)
  return p => ilha.render(<Notas {...p} />)
}
