import { useEffect, useRef, useState } from 'react'

/** Avisa o main (uma vez) quando os dados, o logo e as fontes estão prontos. Devolve o `onLoad` do logo. */
export function usePronto(dados: boolean, logo: { src: string; pronto: boolean }, erro: boolean, onPronto: () => void): { aoCarregarLogo: () => void } {
  const [carregado, setCarregado] = useState<string | null>(null)
  const [fontesOk, setFontesOk] = useState(false)
  const avisou = useRef(false)
  useEffect(() => {
    let vivo = true
    const livres = document.fonts?.ready ?? Promise.resolve()
    void livres.then(() => { if (vivo) setFontesOk(true) }, () => { if (vivo) setFontesOk(true) })
    return () => { vivo = false }
  }, [])
  const logoOk = logo.pronto && carregado === logo.src
  useEffect(() => {
    if (dados && logoOk && fontesOk && !erro && !avisou.current) { avisou.current = true; onPronto() }
  }, [dados, logoOk, fontesOk, erro, onPronto])
  return { aoCarregarLogo: () => setCarregado(logo.src) }
}
