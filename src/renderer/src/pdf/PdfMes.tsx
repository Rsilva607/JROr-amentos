import type { ReactElement } from 'react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { porcentagem } from '@shared/detalhe'
import { formatarData, formatarOs } from '@shared/orcamento'
import { rotuloPeriodo } from '@shared/relatorios'
import type { Periodo } from '@shared/relatorios'
import { DetalheItem } from './DetalheItem'
import { textoGerado, useRelatorioPdf } from './useRelatorioPdf'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'
import './pdf-interno.css'
import './pdf-mes.css'

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const dm = (iso: string): string => formatarData(iso).slice(0, 5)

/** PDF de controle do mês: página 1 com totais, pedidos e fornecedores; depois uma seção por pedido. */
export default function PdfMes({ periodo, onPronto }: { periodo: Periodo; onPronto: () => void }): ReactElement {
  const { dados, erro, setErro } = useRelatorioPdf(periodo)
  const logo = useLogo()
  const { aoCarregarLogo } = usePronto(dados !== null, logo, erro !== null, onPronto)

  if (!dados && erro) return <div className="pdf-erro" role="alert">{erro}</div>
  if (!dados) return <div className="pdf-carregando">Carregando…</div>
  const { rel, dados: d, empresa } = dados
  const porId = new Map(d.aprovados.map((p) => [p.orcamento.id, p.orcamento]))

  return (
    <div className="pdf-mes">
      <div className="pdf-pagina">
        {erro && <div className="pdf-erro" role="alert">{erro}</div>}
        <header className="pdf-hd">
          <img src={logo.src} alt="JR Comunicação Visual" onLoad={aoCarregarLogo}
            onError={() => setErro('Não foi possível carregar o logo para o PDF.')} />
          <div className="pdf-emp">
            <b>{empresa.nome}</b><br />
            {empresa.cnpj.trim() !== '' && <>CNPJ {empresa.cnpj}<br /></>}
            <span className="interno">USO INTERNO</span>
          </div>
        </header>
        <div className="pdf-regua" />
        <div className="pdf-tit">
          <h1>Controle do mês · {rotuloPeriodo(periodo)}</h1>
          <span>pedidos aprovados de {dm(periodo.de)} a {formatarData(periodo.ate)}</span>
        </div>
        <div className="cards4">
          <div><span className="pdf-lbl">Pedidos aprovados</span><b>{rel.aprovados}</b></div>
          <div><span className="pdf-lbl">Faturamento</span><b>{formatarReais(rel.faturamento)}</b></div>
          <div><span className="pdf-lbl">Material (estimado)</span><b>{formatarReais(rel.material)}</b></div>
          <div className="t-entrada"><span className="pdf-lbl">Lucro</span><b>{formatarReais(rel.lucro)}</b></div>
        </div>

        <div className="secao">Pedidos</div>
        <table className="pdf-itens mes">
          <thead><tr><th>OS</th><th>Aprovado</th><th>Cliente · itens</th><th className="n">Total</th><th className="n">Material</th><th className="n">Inst./arte</th><th className="n">Lucro</th></tr></thead>
          <tbody>
            {rel.pedidos.map((p) => (
              <tr key={p.id}>
                <td>{formatarOs(p.os)}</td><td>{dm(p.aprovado)}</td>
                <td><b>{p.clienteNome}</b>{p.resumoItens !== '' && <> · {p.resumoItens}</>}</td>
                <td className="n">{semSimbolo(p.total)}</td><td className="n">{semSimbolo(p.material)}</td>
                <td className="n">{p.instalacaoArte > 0 ? semSimbolo(p.instalacaoArte) : '—'}</td><td className="n l">{semSimbolo(p.lucro)}</td>
              </tr>
            ))}
            <tr className="tot">
              <td colSpan={3}>Total · {rel.pedidos.length} {rel.pedidos.length === 1 ? 'pedido' : 'pedidos'}</td>
              <td className="n">{semSimbolo(rel.faturamento)}</td><td className="n">{semSimbolo(rel.material)}</td>
              <td className="n">{semSimbolo(rel.instalacaoArte)}</td><td className="n">{semSimbolo(rel.lucro)}</td>
            </tr>
          </tbody>
        </table>

        <div className="secao">Material por fornecedor</div>
        <table className="pdf-itens mes">
          <thead><tr><th>Fornecedor</th><th className="n">Gasto estimado</th><th className="n">%</th></tr></thead>
          <tbody>
            {rel.porFornecedor.map((f) => (
              <tr key={f.nome}><td>{f.nome}</td><td className="n">{semSimbolo(f.valor)}</td><td className="n">{porcentagem(f.valor, rel.material)}</td></tr>
            ))}
            <tr className="tot"><td>Total</td><td className="n">{semSimbolo(rel.material)}</td><td className="n">{rel.material > 0 ? '100%' : '0%'}</td></tr>
          </tbody>
        </table>

        <div className="pdf-rodape">
          <div className="pdf-info">
            Nas páginas seguintes: o detalhamento de custo de cada pedido (igual ao PDF interno do orçamento). Valores com base nos custos guardados em cada orçamento.<br />
            {textoGerado()}
          </div>
          <div className="pdf-faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
        </div>
      </div>

      {rel.pedidos.map((p) => {
        const itens = (porId.get(p.id)?.itens ?? []).filter((i) => i.calculado.total !== null)
        return (
          <section key={p.id} className="pdf-pagina mes-pedido">
            <div className="mes-cab">
              <b>OS {formatarOs(p.os)} · {p.clienteNome}</b>
              <span>aprovado {formatarData(p.aprovado)} · {p.atendente} · {p.status === 'entregue' ? 'entregue' : 'em produção'}</span>
            </div>
            {itens.map((i) => <DetalheItem key={i.chave} item={i} />)}
            <div className="pdf-tot resumo-int">
              <div><span className="pdf-lbl">Total do pedido</span><b>{formatarReais(p.total)}</b></div>
              <div><span className="pdf-lbl">Material</span><b>{formatarReais(p.material)}</b></div>
              <div><span className="pdf-lbl">Instalação e arte</span><b>{formatarReais(p.instalacaoArte)}</b></div>
              <div className="t-entrada"><span className="pdf-lbl">Lucro · {porcentagem(p.lucro, p.total)} da venda</span><b>{formatarReais(p.lucro)}</b></div>
            </div>
          </section>
        )
      })}
    </div>
  )
}
