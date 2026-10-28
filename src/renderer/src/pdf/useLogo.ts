import { useCallback, useEffect, useState } from 'react'
import padrao from '../assets/logo-jr.png'

/**
 * Logo do banco (Configurações) ou, sem ele, o logo embutido. `pronto` = a consulta ao banco terminou.
 * `aoErro` vai no `onError` do `<img>`: se o logo do banco não carregar, troca pelo embutido e devolve `true`
 * (o PDF segue normalmente); devolve `false` quando o próprio embutido falhou.
 */
export function useLogo(): { src: string; pronto: boolean; aoErro: () => boolean } {
  const [src, setSrc] = useState<string>(padrao)
  const [pronto, setPronto] = useState(false)
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const r = await window.api.lerLogo?.()
        if (vivo && r && r.ok && r.valor) setSrc(r.valor)
      } catch { /* sem logo do banco: fica o embutido */ }
      if (vivo) setPronto(true)
    })()
    return () => { vivo = false }
  }, [])
  const aoErro = useCallback((): boolean => {
    if (src === padrao) return false
    setSrc(padrao)
    return true
  }, [src])
  return { src, pronto, aoErro }
}
