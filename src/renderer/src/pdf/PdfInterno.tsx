import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { Resposta } from '@shared/api'
import { porcentagem } from '@shared/detalhe'
import { formatarReais } from '@shared/dinheiro'
import { formatarData, formatarOs, resumir } from '@shared/orcamento'
import type { Orcamento, Resumo } from '@shared/orcamento'
import { DetalheItem } from './DetalheItem'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'
import './pdf-interno.css'

interface Dados { o: Orcamento; resumo: Resumo }

async function ler<T>(p: Promise<Resposta<T>>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.erro)
  return r.valor
}

/** Dia (AAAA-MM-DD) de uma data ISO com hora, no fuso local. */
function diaLocal(iso: string): string {
  const d = new Date(iso)
  const dois = (n: number): string => String(n).padStart(2, '0')
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

export default function PdfInterno({ orcamentoId, onPronto }: { orcamentoId: number; onPronto: () => void }): ReactElement {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const logo = useLogo()
  const { aoCarregarLogo } = usePronto(dados !== null, logo, erro !== null, onPronto)

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const o = await ler(window.api.lerOrcamento(orcamentoId))
        const config = await ler(window.api.lerConfig())
        if (vivo) setDados({ o, resumo: resumir(o, config) })
      } catch {
        if (vivo) setErro('Não foi possível carregar o orçamento para o PDF.')
      }
    })()
    return () => { vivo = false }
  }, [orcamentoId])

  if (!dados && erro) return <div className="pdf-erro" role="alert">{erro}</div>
  if (!dados) return <div className="pdf-carregando">Carregando…</div>
  const { o, resumo: r } = dados
  const c = o.cliente
  const itens = o.itens.filter((i) => i.calculado.total !== null)
  const material = itens.reduce((s, i) => s + i.calculado.material, 0)
  const extras = itens.reduce((s, i) => s + i.calculado.instalacao + i.calculado.arte, 0)
  const partes = [formatarData(o.data), o.aprovadoEm ? `aprovado ${formatarData(diaLocal(o.aprovadoEm))}` : null, o.atendente].filter((x): x is string => !!x)

  return (
    <div className="pdf-pagina">
      {erro && <div className="pdf-erro" role="alert">{erro}</div>}
      <header className="pdf-hd">
        <img src={logo.src} alt="JR Comunicação Visual" onLoad={aoCarregarLogo}
          onError={() => setErro('Não foi possível carregar o logo para o PDF.')} />
        <span className="interno">USO INTERNO — não enviar ao cliente</span>
      </header>
      <div className="pdf-regua" />
      <div className="pdf-tit">
        <h1>Orçamento nº {formatarOs(o.os as number)} · detalhamento</h1>
        <span>{partes.join(' · ')}</span>
      </div>
      <section className="pdf-cli">
        <div className="pdf-lbl">Cliente</div>
        <b>{c.nome}</b>{c.telefone.trim() !== '' && <> · {c.telefone}</>}
      </section>

      {itens.map((i) => <DetalheItem key={i.chave} item={i} />)}

      <div className="pdf-totais">
        {(r.desconto > 0 || r.ajusteMinimo > 0) && (
          <div className="pdf-linhas int">
            {r.desconto > 0 && <div><span>Desconto</span><span>-{formatarReais(r.desconto)}</span></div>}
            {r.ajusteMinimo > 0 && <div><span>Ajuste do valor mínimo do pedido</span><span>{formatarReais(r.ajusteMinimo)}</span></div>}
          </div>
        )}
        <div className="pdf-tot resumo-int">
          <div><span className="pdf-lbl">Total do pedido</span><b>{formatarReais(r.total)}</b></div>
          <div><span className="pdf-lbl">Material</span><b>{formatarReais(material)}</b></div>
          <div><span className="pdf-lbl">Instalação e arte</span><b>{formatarReais(extras)}</b></div>
          <div className="t-entrada"><span className="pdf-lbl">Lucro · {porcentagem(r.lucro, r.total)} da venda</span><b>{formatarReais(r.lucro)}</b></div>
        </div>
      </div>

      <div className="pdf-rodape">
        <div className="pdf-info">Custos congelados no momento em que o orçamento foi salvo. Lucro = mão de obra; instalação e arte aparecem separadas.</div>
        <div className="pdf-faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
      </div>
    </div>
  )
}
