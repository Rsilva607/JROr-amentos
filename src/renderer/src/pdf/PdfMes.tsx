import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { formatarData, formatarOs, resumir } from '@shared/orcamento'
import { montarCaixa, rotuloPeriodo } from '@shared/relatorios'
import type { Caixa, Periodo } from '@shared/relatorios'
import { DetalheItem } from './DetalheItem'
import { ResumoInterno } from './ResumoInterno'
import { textoGerado, useRelatorioPdf } from './useRelatorioPdf'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'
import './pdf-interno.css'
import './pdf-mes.css'
import './pdf-multi.css'

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const dm = (iso: string): string => formatarData(iso).slice(0, 5)

/** PDF de controle do mês: página 1 com totais, pedidos e fornecedores; página do caixa; depois uma seção por pedido. */
export default function PdfMes({ periodo, onPronto }: { periodo: Periodo; onPronto: () => void }): ReactElement {
  const { dados, erro, setErro } = useRelatorioPdf(periodo)
  const [caixa, setCaixa] = useState<Caixa | null>(null)
  const logo = useLogo()
  const { aoCarregarLogo } = usePronto(dados !== null && caixa !== null, logo, erro !== null, onPronto)
  const { de, ate } = periodo
  useEffect(() => {
    let vivo = true
    void window.api.dadosCaixa({ de, ate }).then(
      (r) => { if (!vivo) return; if (r.ok) setCaixa(montarCaixa(r.valor)); else setErro('Não foi possível carregar o caixa para o PDF.') },
      () => { if (vivo) setErro('Não foi possível carregar o caixa para o PDF.') },
    )
    return () => { vivo = false }
  }, [de, ate, setErro])

  if ((!dados || !caixa) && erro) return <div className="pdf-erro" role="alert">{erro}</div>
  if (!dados || !caixa) return <div className="pdf-carregando">Carregando…</div>
  const { rel, dados: d, empresa } = dados
  const porId = new Map(d.aprovados.map((p) => [p.orcamento.id, p.orcamento]))
  const somaF = (k: 'material' | 'terceirizado' | 'valor'): number => rel.porFornecedor.reduce((s, f) => s + f[k], 0)

  return (
    <div className="pdf-mes">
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

        <div className="secao">Gasto com fornecedor</div>
        <table className="pdf-itens mes">
          <thead><tr><th>Fornecedor</th><th className="n">Material</th><th className="n">Terceirizado</th><th className="n">Total</th></tr></thead>
          <tbody>
            {rel.porFornecedor.map((f) => (
              <tr key={f.nome}><td>{f.nome}</td><td className="n">{semSimbolo(f.material)}</td><td className="n">{f.terceirizado !== 0 ? semSimbolo(f.terceirizado) : '—'}</td><td className="n">{semSimbolo(f.valor)}</td></tr>
            ))}
            <tr className="tot"><td>Total</td><td className="n">{semSimbolo(somaF('material'))}</td><td className="n">{semSimbolo(somaF('terceirizado'))}</td><td className="n">{semSimbolo(somaF('valor'))}</td></tr>
          </tbody>
        </table>

        <div className="pdf-rodape">
          <div className="pdf-info">
            Nas páginas seguintes: o caixa do mês e o detalhamento de custo de cada pedido (igual ao PDF interno do orçamento). Valores com base nos custos guardados em cada orçamento.<br />
            {textoGerado()}
          </div>
          <div className="pdf-faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
        </div>
      </div>

      <section className="pdf-pagina mes-caixa">
        <div className="pdf-tit">
          <h1>Caixa do mês · {rotuloPeriodo(periodo)}</h1>
          <span>dinheiro recebido de {dm(periodo.de)} a {formatarData(periodo.ate)}: a entrada conta no dia em que o pedido foi aprovado e o restante no dia em que foi entregue</span>
        </div>
        <div className="cards4">
          <div className="t-entrada"><span className="pdf-lbl">Recebido</span><b>{formatarReais(caixa.recebido)}</b></div>
          <div><span className="pdf-lbl">Entradas</span><b>{formatarReais(caixa.entradas.valor)}</b><small>{caixa.entradas.pedidos} {caixa.entradas.pedidos === 1 ? 'pedido aprovado' : 'pedidos aprovados'}</small></div>
          <div><span className="pdf-lbl">Restantes</span><b>{formatarReais(caixa.restantes.valor)}</b><small>{caixa.restantes.pedidos} {caixa.restantes.pedidos === 1 ? 'pedido entregue' : 'pedidos entregues'}</small></div>
          <div><span className="pdf-lbl">Fica para o mês que vem</span><b>{formatarReais(caixa.aReceberTotal)}</b><small>{caixa.aReceber.length} {caixa.aReceber.length === 1 ? 'pedido' : 'pedidos'} em produção</small></div>
        </div>

        <div className="secao">Dinheiro que entrou</div>
        <table className="pdf-itens mes">
          <thead><tr><th>Dia</th><th>OS</th><th>Cliente</th><th>O que entrou</th><th className="n">Valor</th></tr></thead>
          <tbody>
            {caixa.movimentos.map((m) => (
              <tr key={`${m.id}-${m.tipo}`}>
                <td>{dm(m.dia)}</td><td>{formatarOs(m.os)}</td><td>{m.clienteNome}</td>
                <td>{m.tipo === 'entrada' ? `Entrada ${m.entradaPct}%` : 'Restante'}</td><td className="n">{semSimbolo(m.valor)}</td>
              </tr>
            ))}
            <tr className="tot"><td colSpan={4}>Total recebido</td><td className="n">{semSimbolo(caixa.recebido)}</td></tr>
          </tbody>
        </table>

        <div className="secao">Fica para o mês que vem</div>
        <table className="pdf-itens mes">
          <thead><tr><th>OS</th><th>Cliente</th><th>Aprovado</th><th className="n">Falta receber</th></tr></thead>
          <tbody>
            {caixa.aReceber.map((a) => (
              <tr key={a.id}><td>{formatarOs(a.os)}</td><td>{a.clienteNome}</td><td>{dm(a.aprovado)}</td><td className="n">{semSimbolo(a.falta)}</td></tr>
            ))}
            <tr className="tot"><td colSpan={3}>Total a receber</td><td className="n">{semSimbolo(caixa.aReceberTotal)}</td></tr>
          </tbody>
        </table>
      </section>

      {rel.pedidos.map((p) => {
        const orc = porId.get(p.id)
        const itens = (orc?.itens ?? []).filter((i) => i.calculado.total !== null)
        const r = orc ? resumir(orc, d.config) : { desconto: 0, ajusteMinimo: 0 }
        return (
          <section key={p.id} className="pdf-pagina mes-pedido">
            <div className="mes-cab">
              <b>OS {formatarOs(p.os)} · {p.clienteNome}</b>
              <span>aprovado {formatarData(p.aprovado)} · {p.atendente} · {p.status === 'entregue' ? 'entregue' : 'em produção'}</span>
            </div>
            {itens.map((i) => <DetalheItem key={i.chave} item={i} />)}
            <ResumoInterno desconto={r.desconto} ajusteMinimo={r.ajusteMinimo} total={p.total} material={p.material} instalacaoArte={p.instalacaoArte} lucro={p.lucro} />
          </section>
        )
      })}
    </div>
  )
}
