import type { ReactElement } from 'react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { linhasDetalhe, textoMaoDeObra } from '@shared/detalhe'
import type { ItemOrcamento } from '@shared/orcamento'
import './pdf-interno.css'

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)

/** O quadro de um item no PDF interno (e no PDF do mês): custos gravados, material, mão de obra, instalação, arte e lucro. */
export function DetalheItem({ item }: { item: ItemOrcamento }): ReactElement {
  const c = item.calculado
  const q = item.entrada.quantidade ?? 1
  const linhas = linhasDetalhe(item)
  const calculoMo = textoMaoDeObra(item)
  return (
    <section className="det-item">
      <div className="det-cab"><b>{formatarNumero(q, Number.isInteger(q) ? 0 : 2)} × {item.descricao}</b><span>{formatarReais(c.total ?? 0)}</span></div>
      <table className="pdf-itens det">
        <colgroup><col className="c-custo" /><col className="c-calc" /><col className="c-valor" /></colgroup>
        <thead><tr><th>Custo</th><th>Cálculo</th><th className="n">Valor</th></tr></thead>
        <tbody>
          {linhas.map((l, k) => (
            <tr key={k}><td>{l.rotulo}</td><td className="calc">{l.calculo}</td><td className="n">{semSimbolo(l.valor)}</td></tr>
          ))}
          <tr className="sub-t"><td>Material</td><td /><td className="n">{semSimbolo(c.material)}</td></tr>
          {(c.maoDeObraValor ?? 0) > 0 && <tr><td>Mão de obra</td><td className="calc" /><td className="n">{semSimbolo(c.maoDeObraValor as number)}</td></tr>}
          {c.instalacao > 0 && <tr><td>Instalação</td><td className="calc" /><td className="n">{semSimbolo(c.instalacao)}</td></tr>}
          {c.arte > 0 && <tr><td>Arte</td><td className="calc" /><td className="n">{semSimbolo(c.arte)}</td></tr>}
          <tr className="mo"><td>Lucro</td><td className="calc">{calculoMo}</td><td className="n">{semSimbolo(c.maoDeObra)}</td></tr>
        </tbody>
      </table>
    </section>
  )
}
