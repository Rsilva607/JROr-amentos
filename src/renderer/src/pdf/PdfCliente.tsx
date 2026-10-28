import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { Resposta } from '@shared/api'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { ehOs, formatarData, formatarOs, resumir, validadeAte } from '@shared/orcamento'
import type { Orcamento, Resumo } from '@shared/orcamento'
import type { SeedEmpresa } from '@shared/seed'
import { AnexoPdf, useAnexo } from './AnexoPdf'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'

interface Dados { o: Orcamento; empresa: SeedEmpresa; condicoes: string[]; resumo: Resumo }

async function ler<T>(p: Promise<Resposta<T>>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.erro)
  return r.valor
}

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const casas = (n: number): number => (Number.isInteger(n) ? 0 : 2)

export default function PdfCliente({ orcamentoId, onPronto }: { orcamentoId: number; onPronto: () => void }): ReactElement {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const logo = useLogo()
  const anexo = useAnexo(dados ? (dados.o.anexo ?? null) : undefined)
  const { aoCarregarLogo } = usePronto(dados !== null && anexo.pronto, logo, erro !== null, onPronto)

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const o = await ler(window.api.lerOrcamento(orcamentoId))
        const empresa = await ler(window.api.lerEmpresa())
        const condicoes = await ler(window.api.lerCondicoes())
        const config = await ler(window.api.lerConfig())
        if (vivo) setDados({ o, empresa, condicoes, resumo: resumir(o, config) })
      } catch {
        if (vivo) setErro('Não foi possível carregar o orçamento para o PDF.')
      }
    })()
    return () => { vivo = false }
  }, [orcamentoId])

  if (!dados && erro) return <div className="pdf-erro" role="alert">{erro}</div>
  if (!dados) return <div className="pdf-carregando">Carregando…</div>
  const { o, empresa: e, condicoes, resumo: r } = dados
  const c = o.cliente
  const cheio = (x: string): boolean => x.trim() !== ''
  const endereco = [[c.rua, c.numero].filter(cheio).join(', '), c.bairro, c.cidade].filter(cheio)
  const temEndereco = [c.rua, c.bairro, c.cidade].some(cheio)
  const formas = o.pagamento.filter(cheio)
  const temPagamento = formas.length > 0 || cheio(e.pix)

  return (
    <div className="pdf-pagina">
      {erro && <div className="pdf-erro" role="alert">{erro}</div>}
      <header className="pdf-hd">
        <img src={logo.src} alt="JR Comunicação Visual" onLoad={aoCarregarLogo}
          onError={() => { if (!logo.aoErro()) setErro('Não foi possível carregar o logo para o PDF.') }} />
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

      <AnexoPdf anexo={anexo} />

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
