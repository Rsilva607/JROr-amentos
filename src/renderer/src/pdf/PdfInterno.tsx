import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { Resposta } from '@shared/api'
import { formatarReais } from '@shared/dinheiro'
import { ehOs, formatarData, formatarOs, resumir } from '@shared/orcamento'
import type { Orcamento, Resumo } from '@shared/orcamento'
import { DetalheItem } from './DetalheItem'
import { ResumoInterno } from './ResumoInterno'
import { AnexoPdf, useAnexo } from './AnexoPdf'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'
import './pdf-interno.css'
import './pdf-multi.css'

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
  const anexo = useAnexo(dados ? (dados.o.anexo ?? null) : undefined)
  const { aoCarregarLogo } = usePronto(dados !== null && anexo.pronto, logo, erro !== null, onPronto)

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
          onError={() => { if (!logo.aoErro()) setErro('Não foi possível carregar o logo para o PDF.') }} />
        <span className="interno">USO INTERNO — não enviar ao cliente</span>
      </header>
      <div className="pdf-regua" />
      <div className="pdf-tit">
        <h1>{ehOs(o.status) ? 'Ordem de Serviço' : 'Orçamento'} nº {formatarOs(o.os as number)} · detalhamento</h1>
        <span>{partes.join(' · ')}</span>
      </div>
      <section className="pdf-cli">
        <div className="pdf-lbl">Cliente</div>
        <b>{c.nome}</b>{c.telefone.trim() !== '' && <> · {c.telefone}</>}
      </section>

      {itens.map((i) => <DetalheItem key={i.chave} item={i} />)}

      <ResumoInterno desconto={r.desconto} ajusteMinimo={r.ajusteMinimo} total={r.total} material={material} instalacaoArte={extras} lucro={r.lucro} />

      <AnexoPdf anexo={anexo} />

      <div className="pdf-rodape">
        <div className="pdf-info">Custos congelados no momento em que o orçamento foi salvo. O lucro inclui a mão de obra; instalação e arte aparecem separadas.</div>
        <div className="pdf-faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
      </div>
    </div>
  )
}
