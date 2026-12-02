import { quantidadeLinha } from '@shared/detalhe'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import type { ItemCalculado } from '@shared/motor/item'

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')
const reais = (c: number): string => formatarNumero(c / 100, 2)

/** Caixa do preço: material · lucro (· mão de obra), total grande e preço por unidade. */
export function CaixaPreco({ item, rotuloUnidade = 'un' }: { item: ItemCalculado | null; rotuloUnidade?: string }): React.JSX.Element {
  const ok = item !== null && item.total !== null
  const mo = item?.maoDeObraValor ?? 0
  const t = item?.terceirizado
  // o terceirizado já está dentro do material: aqui aparece separado do material próprio
  const proprio = (item?.material ?? 0) - (t?.custo ?? 0)
  const partes = !ok ? [] : [
    ...(!t || proprio > 0 ? [`Material ${formatarReais(proprio)}`] : []),
    ...(t ? [`terceirizado ${formatarReais(t.custo)}${t.fornecedorNome ? ` (${t.fornecedorNome})` : ''}`] : []),
    `lucro ${formatarReais(item.maoDeObra)}`,
    ...(mo > 0 ? [`mão de obra ${formatarReais(mo)}`] : []),
  ]
  return (
    <div className="caixa-preco">
      <div className="mini"><span>{ok ? partes.join(' · ') : 'Material e lucro: —'}</span></div>
      <div className="linha-total">
        <span className="grande" data-testid="preco-total">{ok ? formatarReais(item.total as number) : '—'}</span>
        <span className="unit" data-testid="preco-unitario">{ok && item.unitario !== null ? `${formatarReais(item.unitario)} / ${rotuloUnidade}` : '—'}</span>
      </div>
    </div>
  )
}

/** Como o preço foi formado: linhas de custo, material, lucro, fixos (mão de obra, instalação, arte), arredondamento e avisos (valores sem "R$"). */
export function DetalheCusto({ item }: { item: ItemCalculado }): React.JSX.Element {
  const aviso = item.encaixe?.resultado.aviso ?? null
  const avisos = item.avisos.filter((a) => a !== aviso)   // o do encaixe já aparece no desenho
  const calculado = item.total !== null
  const arredondou = calculado && item.precoCalculado !== null && item.precoCalculado !== item.total
  return (
    <details className="detalhe-custo" open aria-label="Detalhe do custo">
      <summary>
        <span>Detalhe do custo</span>
        {arredondou && <span>{formatarReais(item.precoCalculado as number)} → {formatarReais(item.total as number)}</span>}
      </summary>
      {item.linhas.length > 0 && (
        <table>
          <tbody>
            {item.linhas.map((l, i) => (
              <tr key={i}>
                <td>{l.terceirizado ? l.rotulo : `${l.rotulo} · ${quantidadeLinha(l, item.encaixe)}`}</td>
                <td className="n">{reais(Math.round(l.custo))}</td>
              </tr>
            ))}
            <tr className="sep"><td>Material</td><td className="n" data-testid="detalhe-material">{reais(item.material)}</td></tr>
            <tr><td>Lucro ({num(item.maoDeObraPct)}%)</td><td className="n" data-testid="detalhe-mo">{calculado ? reais(item.maoDeObra) : '—'}</td></tr>
            {(item.maoDeObraValor ?? 0) > 0 && <tr><td>Mão de obra</td><td className="n">{reais(item.maoDeObraValor as number)}</td></tr>}
            {item.instalacao > 0 && <tr><td>Instalação</td><td className="n">{reais(item.instalacao)}</td></tr>}
            {item.arte > 0 && <tr><td>Arte</td><td className="n">{reais(item.arte)}</td></tr>}
            {arredondou && <tr className="sep"><td>Arredondado para</td><td className="n">{reais(item.total as number)}</td></tr>}
          </tbody>
        </table>
      )}
      {item.ajustadoManualmente && <div className="sub">Preço ajustado manualmente.</div>}
      {avisos.map((a) => <div key={a} className="aviso" role="note">{a}</div>)}
    </details>
  )
}
