import type { ReactElement } from 'react'
import { porcentagem } from '@shared/detalhe'
import { formatarReais } from '@shared/dinheiro'

interface Props { desconto: number; ajusteMinimo: number; total: number; material: number; instalacaoArte: number; lucro: number }

/** Linhas de desconto/ajuste do mínimo e os 4 totais do detalhamento interno (PDF interno e páginas do PDF do mês). */
export function ResumoInterno({ desconto, ajusteMinimo, total, material, instalacaoArte, lucro }: Props): ReactElement {
  return (
    <div className="pdf-totais">
      {(desconto > 0 || ajusteMinimo > 0) && (
        <div className="pdf-linhas int">
          {desconto > 0 && <div><span>Desconto</span><span>-{formatarReais(desconto)}</span></div>}
          {ajusteMinimo > 0 && <div><span>Ajuste do valor mínimo do pedido</span><span>{formatarReais(ajusteMinimo)}</span></div>}
        </div>
      )}
      <div className="pdf-tot resumo-int">
        <div><span className="pdf-lbl">Total do pedido</span><b>{formatarReais(total)}</b></div>
        <div><span className="pdf-lbl">Material</span><b>{formatarReais(material)}</b></div>
        <div><span className="pdf-lbl">Instalação e arte</span><b>{formatarReais(instalacaoArte)}</b></div>
        <div className="t-entrada"><span className="pdf-lbl">Lucro · {porcentagem(lucro, total)} da venda</span><b>{formatarReais(lucro)}</b></div>
      </div>
    </div>
  )
}
