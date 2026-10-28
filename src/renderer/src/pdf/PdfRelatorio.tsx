import type { ReactElement } from 'react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { porcentagem } from '@shared/detalhe'
import { formatarData, formatarOs } from '@shared/orcamento'
import { rotuloPeriodo } from '@shared/relatorios'
import type { Periodo } from '@shared/relatorios'
import { textoGerado, useRelatorioPdf } from './useRelatorioPdf'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'
import './pdf-interno.css'
import './pdf-mes.css'
import './pdf-multi.css'

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const dm = (iso: string): string => formatarData(iso).slice(0, 5)

/** PDF dos mesmos quadros da tela de Relatórios, em A4. */
export default function PdfRelatorio({ periodo, onPronto }: { periodo: Periodo; onPronto: () => void }): ReactElement {
  const { dados, erro, setErro } = useRelatorioPdf(periodo)
  const logo = useLogo()
  const { aoCarregarLogo } = usePronto(dados !== null, logo, erro !== null, onPronto)

  if (!dados && erro) return <div className="pdf-erro" role="alert">{erro}</div>
  if (!dados) return <div className="pdf-carregando">Carregando…</div>
  const { rel, empresa } = dados

  return (
    <div className="pdf-pagina">
      {erro && <div className="pdf-erro" role="alert">{erro}</div>}
      <header className="pdf-hd">
        <img src={logo.src} alt="JR Comunicação Visual" onLoad={aoCarregarLogo}
          onError={() => { if (!logo.aoErro()) setErro('Não foi possível carregar o logo para o PDF.') }} />
        <div className="pdf-emp">
          <b>{empresa.nome}</b><br />
          {empresa.cnpj.trim() !== '' && <>CNPJ {empresa.cnpj}<br /></>}
          <span className="interno">USO INTERNO</span>
        </div>
      </header>
      <div className="pdf-regua" />
      <div className="pdf-tit">
        <h1>Relatório · {rotuloPeriodo(periodo)}</h1>
        <span>{formatarData(periodo.de)} a {formatarData(periodo.ate)}</span>
      </div>
      <div className="cards4">
        <div><span className="pdf-lbl">Pedidos aprovados</span><b>{rel.aprovados}</b><small>de {rel.orcados} orçados · fechamento {rel.taxaFechamento}%</small></div>
        <div><span className="pdf-lbl">Faturamento</span><b>{formatarReais(rel.faturamento)}</b><small>orçado: {formatarReais(rel.orcadoValor)}</small></div>
        <div><span className="pdf-lbl">Gasto com material</span><b>{formatarReais(rel.material)}</b><small>+ {formatarReais(rel.instalacaoArte)} instalação e arte</small></div>
        <div className="t-entrada"><span className="pdf-lbl">Lucro (mão de obra)</span><b>{formatarReais(rel.lucro)}</b><small>{porcentagem(rel.lucro, rel.faturamento)} do faturamento</small></div>
      </div>

      <div className="secao">Gasto com material por fornecedor</div>
      <table className="pdf-itens mes">
        <thead><tr><th>Fornecedor</th><th className="n">Gasto estimado</th><th className="n">%</th></tr></thead>
        <tbody>
          {rel.porFornecedor.map((f) => (
            <tr key={f.nome}><td>{f.nome}</td><td className="n">{semSimbolo(f.valor)}</td><td className="n">{porcentagem(f.valor, rel.material)}</td></tr>
          ))}
          <tr className="tot"><td>Total</td><td className="n">{semSimbolo(rel.material)}</td><td className="n">{rel.material > 0 ? '100%' : '0%'}</td></tr>
        </tbody>
      </table>

      <div className="secao">Serviços mais vendidos</div>
      <table className="pdf-itens mes">
        <thead><tr><th>Categoria</th><th className="n">Pedidos</th><th className="n">Faturamento</th></tr></thead>
        <tbody>{rel.servicos.map((s) => <tr key={s.categoria}><td>{s.categoria}</td><td className="n">{s.pedidos}</td><td className="n">{semSimbolo(s.valor)}</td></tr>)}</tbody>
      </table>

      <div className="secao">Clientes que mais compram</div>
      <table className="pdf-itens mes">
        <thead><tr><th>Cliente</th><th className="n">Pedidos</th><th className="n">Total</th></tr></thead>
        <tbody>{rel.clientes.map((c) => <tr key={c.nome}><td>{c.nome}</td><td className="n">{c.pedidos}</td><td className="n">{semSimbolo(c.valor)}</td></tr>)}</tbody>
      </table>

      <div className="secao">Por atendente</div>
      <table className="pdf-itens mes">
        <thead><tr><th>Atendente</th><th className="n">Orçados</th><th className="n">Aprovados</th><th className="n">Fechamento</th><th className="n">Faturamento</th></tr></thead>
        <tbody>
          {rel.atendentes.map((a) => (
            <tr key={a.nome}><td>{a.nome}</td><td className="n">{a.orcados}</td><td className="n">{a.aprovados}</td><td className="n">{a.taxa}%</td><td className="n">{semSimbolo(a.valor)}</td></tr>
          ))}
        </tbody>
      </table>

      <div className="secao">Pedidos aprovados no período</div>
      <table className="pdf-itens mes">
        <thead><tr><th>OS</th><th>Aprovado</th><th>Cliente</th><th>Atendente</th><th className="n">Total</th><th className="n">Material</th><th className="n">Lucro</th><th>Situação</th></tr></thead>
        <tbody>
          {rel.pedidos.map((p) => (
            <tr key={p.id}>
              <td>{formatarOs(p.os)}</td><td>{dm(p.aprovado)}</td><td><b>{p.clienteNome}</b></td><td>{p.atendente}</td>
              <td className="n">{semSimbolo(p.total)}</td><td className="n">{semSimbolo(p.material)}</td><td className="n l">{semSimbolo(p.lucro)}</td>
              <td>{p.status === 'entregue' ? 'Entregue' : 'Em produção'}</td>
            </tr>
          ))}
          <tr className="tot">
            <td colSpan={4}>Total · {rel.pedidos.length} {rel.pedidos.length === 1 ? 'pedido' : 'pedidos'}</td>
            <td className="n">{semSimbolo(rel.faturamento)}</td><td className="n">{semSimbolo(rel.material)}</td><td className="n">{semSimbolo(rel.lucro)}</td><td />
          </tr>
        </tbody>
      </table>

      <div className="pdf-rodape">
        <div className="pdf-info">{textoGerado()}</div>
        <div className="pdf-faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
      </div>
    </div>
  )
}
