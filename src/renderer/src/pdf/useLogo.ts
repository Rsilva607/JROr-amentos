import { useEffect, useState } from 'react'
import padrao from '../assets/logo-jr.png'

/** Logo do banco (Configurações) ou, sem ele, o logo embutido. `pronto` = a consulta ao banco terminou. */
export function useLogo(): { src: string; pronto: boolean } {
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
  return { src, pronto }
}
