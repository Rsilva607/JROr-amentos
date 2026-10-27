import { formatarNumero, lerNumero } from '@shared/dinheiro'
import { CampoNumerico } from './CampoNumerico'
import type { PropsNumerico } from './CampoNumerico'

const formatar = (n: number): string => formatarNumero(n, 3).replace(/,?0+$/, '')

/** Número em pt-BR (medidas, quantidades, percentuais): "1,5" vira 1.5. */
export function CampoMedida(props: PropsNumerico): React.JSX.Element {
  return <CampoNumerico {...props} ler={lerNumero} formatar={formatar} />
}
