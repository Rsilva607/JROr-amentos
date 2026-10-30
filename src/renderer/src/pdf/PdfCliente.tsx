import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { Resposta } from '@shared/api'
import { resumir } from '@shared/orcamento'
import type { Orcamento, Resumo } from '@shared/orcamento'
import type { SeedEmpresa } from '@shared/seed'
import { AnexoPdf, useAnexo } from './AnexoPdf'
import { PaginaCliente } from './PaginaCliente'
import { useLogo } from './useLogo'
import { usePronto } from './usePronto'
import './pdf.css'

interface Dados { o: Orcamento; empresa: SeedEmpresa; condicoes: string[]; resumo: Resumo }

async function ler<T>(p: Promise<Resposta<T>>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.erro)
  return r.valor
}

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
  return (
    <PaginaCliente
      {...dados} logoSrc={logo.src} erro={erro} anexo={<AnexoPdf anexo={anexo} />} onLogo={aoCarregarLogo}
      onLogoErro={() => { if (!logo.aoErro()) setErro('Não foi possível carregar o logo para o PDF.') }}
    />
  )
}
