import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Resposta } from '@shared/api'

export interface AcaoAviso { rotulo: string; aoClicar: () => void }

interface Ctx {
  /** Desembrulha a resposta; em erro mostra o aviso e devolve undefined (nunca rejeita). */
  chamar: <T>(p: Promise<Resposta<T>>) => Promise<T | undefined>
  /** Para chamadas sem retorno (void): true se deu certo; em erro mostra o aviso e devolve false. */
  tentar: (p: Promise<Resposta<unknown>>) => Promise<boolean>
  informar: (texto: string, acao?: AcaoAviso) => void
}

const Contexto = createContext<Ctx | null>(null)

export function AvisoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [aviso, setAviso] = useState<{ tipo: 'erro' | 'info'; texto: string; acao?: AcaoAviso } | null>(null)

  const chamar = useCallback(async <T,>(p: Promise<Resposta<T>>): Promise<T | undefined> => {
    try {
      const r = await p
      if (r.ok) return r.valor
      setAviso({ tipo: 'erro', texto: r.erro })
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : String(e) })
    }
    return undefined
  }, [])
  const tentar = useCallback(async (p: Promise<Resposta<unknown>>): Promise<boolean> => {
    try {
      const r = await p
      if (r.ok) return true
      setAviso({ tipo: 'erro', texto: r.erro })
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : String(e) })
    }
    return false
  }, [])
  const informar = useCallback((texto: string, acao?: AcaoAviso) => setAviso({ tipo: 'info', texto, acao }), [])
  const valor = useMemo(() => ({ chamar, tentar, informar }), [chamar, tentar, informar])

  return (
    <Contexto.Provider value={valor}>
      {children}
      {aviso && (
        <div className={`faixa-aviso ${aviso.tipo}`} role={aviso.tipo === 'erro' ? 'alert' : 'status'}>
          <span>{aviso.texto}</span>
          {aviso.acao && <button type="button" className="btn peq" onClick={aviso.acao.aoClicar}>{aviso.acao.rotulo}</button>}
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso(null)}>×</button>
        </div>
      )}
    </Contexto.Provider>
  )
}

export function useAviso(): Ctx {
  const c = useContext(Contexto)
  if (!c) throw new Error('AvisoProvider ausente')
  return c
}
