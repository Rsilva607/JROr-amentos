import { formatarNumero, lerReais } from '@shared/dinheiro'
import { CampoNumerico } from './CampoNumerico'
import type { PropsNumerico } from './CampoNumerico'

/** Valor em centavos. Aceita "1.234,56", "R$ 60", "60"; mostra "1.234,56" ao sair do campo. */
export function CampoReais(props: PropsNumerico): React.JSX.Element {
  return <CampoNumerico prefixo="R$" {...props} ler={lerReais} formatar={(c) => formatarNumero(c / 100, 2)} />
}
