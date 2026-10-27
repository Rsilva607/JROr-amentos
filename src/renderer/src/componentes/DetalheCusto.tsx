import { formatarNumero, formatarReais } from '@shared/dinheiro'
import type { ItemCalculado } from '@shared/motor/item'

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')

/** Caixa do preço: material · mão de obra, total grande e preço por unidade. */
export function CaixaPreco({ item, rotuloUnidade = 'un' }: { item: ItemCalculado | null; rotuloUnidade?: string }): React.JSX.Element {
  const ok = item !== null && item.total !== null
  return (
    <div className="caixa-preco">
      <div className="mini"><span>{ok ? `Material ${formatarReais(item.material)} · mão de obra ${formatarReais(item.maoDeObra)}` : 'Material e mão de obra: —'}</span></div>
      <div className="linha-total">
        <span className="grande" data-testid="preco-total">{ok ? formatarReais(item.total as number) : '—'}</span>
        <span className="unit" data-testid="preco-unitario">{ok && item.unitario !== null ? `${formatarReais(item.unitario)} / ${rotuloUnidade}` : '—'}</span>
      </div>
    </div>
  )
}

/** Como o preço foi formado: linhas de custo, material, mão de obra, fixos e avisos. */
export function DetalheCusto({ item }: { item: ItemCalculado }): React.JSX.Element {
  const aviso = item.encaixe?.resultado.aviso ?? null
  const avisos = item.avisos.filter((a) => a !== aviso)   // o do encaixe já aparece no desenho
  const calculado = item.total !== null
  return (
    <section className="detalhe-custo" aria-label="Detalhe do custo">
      <div className="lbl">Detalhe do custo</div>
      {item.linhas.length > 0 && (
        <table>
          <thead><tr><th>Item</th><th className="n">Quantidade</th><th className="n">Custo</th></tr></thead>
          <tbody>
            {item.linhas.map((l, i) => (
              <tr key={i}>
                <td>{l.rotulo}</td>
                <td className="n">{num(l.quantidade)} {l.unidade}</td>
                <td className="n">{formatarReais(Math.round(l.custo))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="tot"><td colSpan={2}>Material</td><td className="n" data-testid="detalhe-material">{formatarReais(item.material)}</td></tr>
            <tr><td colSpan={2}>Mão de obra ({num(item.maoDeObraPct)}%)</td><td className="n" data-testid="detalhe-mo">{calculado ? formatarReais(item.maoDeObra) : '—'}</td></tr>
            {item.instalacao > 0 && <tr><td colSpan={2}>Instalação</td><td className="n">{formatarReais(item.instalacao)}</td></tr>}
            {item.arte > 0 && <tr><td colSpan={2}>Arte</td><td className="n">{formatarReais(item.arte)}</td></tr>}
          </tfoot>
        </table>
      )}
      {calculado && item.precoCalculado !== null && item.precoCalculado !== item.total && (
        <div className="sub">Pela fórmula o preço seria {formatarReais(item.precoCalculado)}.</div>
      )}
      {item.ajustadoManualmente && <div className="sub">Preço ajustado manualmente.</div>}
      {avisos.map((a) => <div key={a} className="aviso" role="note">{a}</div>)}
    </section>
  )
}
