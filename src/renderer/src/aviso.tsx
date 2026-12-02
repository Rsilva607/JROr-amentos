import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Resposta } from '@shared/api'
import { semMovimento } from './movimento'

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
  const [aviso, setAvisoJa] = useState<{ n: number; tipo: 'erro' | 'info'; texto: string; acao?: AcaoAviso; saindo?: boolean } | null>(null)
  const contador = useRef(0)
  // cada aviso novo ganha um número: entra de novo com a mola e não é apagado pela saída do anterior
  const setAviso = useCallback((a: { tipo: 'erro' | 'info'; texto: string; acao?: AcaoAviso }) => setAvisoJa({ ...a, n: ++contador.current }), [])
  /** Fecha deslizando; o aviso só sai da tela quando a animação termina. */
  const fechar = (): void => {
    if (!aviso) return
    if (semMovimento()) { setAvisoJa(null); return }
    const n = aviso.n
    setAvisoJa((a) => (a && a.n === n ? { ...a, saindo: true } : a))
    setTimeout(() => setAvisoJa((a) => (a && a.n === n ? null : a)), 220)
  }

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
        <div key={aviso.n} className={`faixa-aviso ${aviso.tipo}${aviso.saindo ? ' sai' : ''}`} role={aviso.tipo === 'erro' ? 'alert' : 'status'}>
          <span>{aviso.texto}</span>
          {aviso.acao && <button type="button" className="btn peq" onClick={aviso.acao.aoClicar}>{aviso.acao.rotulo}</button>}
          <button type="button" aria-label="Fechar aviso" onClick={fechar}>×</button>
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
