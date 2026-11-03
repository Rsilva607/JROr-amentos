import type { ReactElement, ReactNode } from 'react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { ehOs, formatarData, formatarOs, validadeAte } from '@shared/orcamento'
import type { Orcamento, Resumo } from '@shared/orcamento'
import type { SeedEmpresa } from '@shared/seed'

interface Props {
  o: Orcamento; empresa: SeedEmpresa; condicoes: string[]; resumo: Resumo; logoSrc: string
  /** Mensagem de erro mostrada no topo da página (só o PDF usa). */
  erro?: string | null
  anexo?: ReactNode; onLogo?: () => void; onLogoErro?: () => void
}

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const casas = (n: number): number => (Number.isInteger(n) ? 0 : 2)

/** A página A4 do PDF do cliente, sem carregar dados: usada pelo PDF e pela prévia das Configurações. */
export function PaginaCliente({ o, empresa: e, condicoes, resumo: r, logoSrc, erro, anexo, onLogo, onLogoErro }: Props): ReactElement {
  const c = o.cliente
  const cheio = (x: string): boolean => x.trim() !== ''
  const endereco = [[c.rua, c.numero].filter(cheio).join(', '), c.bairro, c.cidade].filter(cheio)
  const temEndereco = [c.rua, c.bairro, c.cidade].some(cheio)
  const formas = o.pagamento.filter(cheio)
  const temPagamento = formas.length > 0 || cheio(e.pix)

  return (
    <div className="pdf-pagina">
      {o.marcaDagua && (
        <div className="pdf-marca" aria-hidden="true">
          <div className="pdf-marca-grade">
            {Array.from({ length: 60 }, (_, k) => (
              <div key={k} className="pdf-marca-bloco">
                <img src={logoSrc} alt="" /><b>CONFIDENCIAL</b><span>{c.nome} · OS {formatarOs(o.os as number)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {erro &&<div className="pdf-erro" role="alert">{erro}</div>}
      <header className="pdf-hd">
        <img src={logoSrc} alt="JR Comunicação Visual" onLoad={onLogo} onError={onLogoErro} />
        <div className="pdf-emp">
          <b>{e.nome}</b><br />
          {cheio(e.cnpj) && <>CNPJ {e.cnpj}<br /></>}
          {[e.whatsapp, e.email].filter(cheio).join(' · ')}<br />
          {e.endereco}
        </div>
      </header>
      <div className="pdf-regua" />
      <div className="pdf-tit">
        {/* aprovado vira Ordem de Serviço: a validade do orçamento deixa de valer */}
        <h1>{ehOs(o.status) ? 'Ordem de Serviço' : 'Orçamento'} nº {formatarOs(o.os as number)}</h1>
        <span>{formatarData(o.data)}{ehOs(o.status) ? '' : ` · válido até ${formatarData(validadeAte(o))}`}</span>
      </div>
      <section className="pdf-cli">
        <div className="pdf-lbl">Cliente</div>
        <b>{c.nome}</b>{cheio(c.telefone) && <> · {c.telefone}</>}
        {cheio(c.documento) && <div>CPF/CNPJ: {c.documento}</div>}
        {temEndereco && <div>{endereco.join(' · ')}</div>}
      </section>

      <table className="pdf-itens">
        <thead>
          <tr><th>Qtd</th><th>Descrição</th><th className="n">Unit.</th><th className="n">Total</th></tr>
        </thead>
        <tbody>
          {o.itens.filter((i) => i.calculado.total !== null).map((i) => (
            <tr key={i.chave}>
              <td className="q">{formatarNumero(i.entrada.quantidade ?? 1, casas(i.entrada.quantidade ?? 1))}</td>
              <td className="d">{i.descricao}</td>
              <td className="n">{i.ocultarUnitario || i.calculado.unitario === null ? '—' : semSimbolo(i.calculado.unitario)}</td>
              <td className="n">{semSimbolo(i.calculado.total as number)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="pdf-totais">
        {(r.desconto > 0 || r.minimoAplicado) && (
          <div className="pdf-linhas">
            {r.desconto > 0 && <div><span>Desconto</span><span>-{formatarReais(r.desconto)}</span></div>}
            {r.minimoAplicado && <div><span>Valor mínimo do pedido</span><span>{formatarReais(r.total)}</span></div>}
          </div>
        )}
        <div className="pdf-tot">
          <div className="t-total"><span className="pdf-lbl">Total</span><b>{formatarReais(r.total)}</b></div>
          <div className="t-entrada"><span className="pdf-lbl">Entrada {formatarNumero(o.entradaPct, casas(o.entradaPct))}%</span><b>{formatarReais(r.entrada)}</b></div>
          <div className="t-resto"><span className="pdf-lbl">Na retirada</span><b>{formatarReais(r.restante)}</b></div>
        </div>
      </div>

      {anexo}

      <div className="pdf-rodape">
        <div className="pdf-info">
          {cheio(o.prazo) && <><div className="pdf-lbl">Prazo de entrega</div><div>{o.prazo}</div></>}
          {temPagamento && <div className="pdf-lbl">Pagamento</div>}
          {formas.length > 0 && <div>{formas.join(' · ')}</div>}
          {cheio(e.pix) && <div>PIX: {e.pix}{cheio(e.titularPix) && <> — {e.titularPix}</>}</div>}
          {cheio(o.observacoes) && <><div className="pdf-lbl">Observações</div><div className="pdf-obs">{o.observacoes}</div></>}
          {condicoes.length > 0 && (
            <>
              <div className="pdf-lbl">Condições</div>
              <ol className="pdf-cond">{condicoes.map((t, k) => <li key={k}>{t}</li>)}</ol>
            </>
          )}
        </div>
        <div className="pdf-faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
      </div>
    </div>
  )
}
