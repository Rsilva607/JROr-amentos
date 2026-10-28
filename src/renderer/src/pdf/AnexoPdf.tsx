import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'

/** Anexos que viram imagem no PDF; o resto (PDF, Corel…) fica só como anexo. */
const IMAGEM = /\.(png|jpe?g|webp|gif)$/i

export interface Anexo { src: string | null; pronto: boolean; aoCarregar: () => void; aoErro: () => void }

/**
 * Carrega o anexo de imagem do orçamento. `pronto` = não há imagem, ou ela já carregou (ou falhou e some do PDF).
 * `caminho` undefined = o orçamento ainda não chegou.
 */
export function useAnexo(caminho: string | null | undefined): Anexo {
  const [src, setSrc] = useState<string | null>(null)
  const [pronto, setPronto] = useState(false)
  useEffect(() => {
    if (caminho === undefined) return
    setSrc(null)
    if (caminho === null || !IMAGEM.test(caminho)) { setPronto(true); return }
    setPronto(false)
    let vivo = true
    void (async () => {
      let valor: string | null = null
      try {
        const r = await window.sistema.lerAnexoImagem(caminho)
        if (r.ok) valor = r.valor
      } catch { /* sem imagem: o PDF sai sem ela */ }
      if (!vivo) return
      if (valor) setSrc(valor)
      else setPronto(true)
    })()
    return () => { vivo = false }
  }, [caminho])
  return { src, pronto, aoCarregar: () => setPronto(true), aoErro: () => { setSrc(null); setPronto(true) } }
}

export function AnexoPdf({ anexo }: { anexo: Anexo }): ReactElement | null {
  if (!anexo.src) return null
  return (
    <section className="pdf-anexo">
      <div className="pdf-lbl">Arte / referência</div>
      <img src={anexo.src} alt="" onLoad={anexo.aoCarregar} onError={anexo.aoErro} />
    </section>
  )
}
