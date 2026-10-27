import { useCallback, useEffect, useState } from 'react'
import type { Resposta } from '@shared/api'
import { useAviso } from './aviso'

/** Carrega uma lista da API (mostrando erros no aviso) e devolve `recarregar` para usar após gravações. */
export function useLista<T>(carregar: () => Promise<Resposta<T[]>>): { lista: T[]; carregando: boolean; recarregar: () => Promise<void> } {
  const { chamar } = useAviso()
  const [lista, setLista] = useState<T[]>([])
  const [carregando, setCarregando] = useState(true)

  const recarregar = useCallback(async () => {
    const v = await chamar(carregar())
    if (v) setLista(v)
    setCarregando(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chamar])

  useEffect(() => { void recarregar() }, [recarregar])
  return { lista, carregando, recarregar }
}
