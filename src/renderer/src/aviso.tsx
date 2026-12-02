import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import type { Resposta } from '@shared/api'
import { traduzirErro } from '@shared/erros'
import type { ErroAmigavel } from '@shared/erros'
import { semMovimento } from './movimento'

export interface AcaoAviso { rotulo: string; aoClicar: () => void }

/** Opções de `chamar`/`tentar`: botão "Tentar de novo" no aviso e se a falha foi só de leitura (nada se perdeu). */
export interface OpcoesErro { tentarDeNovo?: () => void; leitura?: boolean }

interface Ctx {
  /** Desembrulha a resposta; em erro mostra o aviso e devolve undefined (nunca rejeita). */
  chamar: <T>(p: Promise<Resposta<T>>, opcoes?: OpcoesErro) => Promise<T | undefined>
  /** Para chamadas sem retorno (void): true se deu certo; em erro mostra o aviso e devolve false. */
  tentar: (p: Promise<Resposta<unknown>>, opcoes?: OpcoesErro) => Promise<boolean>
  informar: (texto: string, acao?: AcaoAviso) => void
}

type Aviso =
  | { tipo: 'info'; texto: string; acao?: AcaoAviso }
  | { tipo: 'erro'; erro: ErroAmigavel; tentarDeNovo?: () => void }

const Contexto = createContext<Ctx | null>(null)
const textoDe = (e: unknown): string => (e instanceof Error ? e.message : String(e))

export function AvisoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [aviso, setAvisoJa] = useState<(Aviso & { n: number; saindo?: boolean }) | null>(null)
  const contador = useRef(0)
  // cada aviso novo ganha um número: entra de novo com a mola e não é apagado pela saída do anterior
  const setAviso = useCallback((a: Aviso) => setAvisoJa({ ...a, n: ++contador.current }), [])
  const erro = useCallback((bruto: string, o: OpcoesErro = {}) => {
    setAviso({ tipo: 'erro', erro: traduzirErro(bruto, { leitura: o.leitura }), tentarDeNovo: o.tentarDeNovo })
  }, [setAviso])
  /** Fecha deslizando; o aviso só sai da tela quando a animação termina. */
  const fechar = (): void => {
    if (!aviso) return
    if (semMovimento()) { setAvisoJa(null); return }
    const n = aviso.n
    setAvisoJa((a) => (a && a.n === n ? { ...a, saindo: true } : a))
    setTimeout(() => setAvisoJa((a) => (a && a.n === n ? null : a)), 220)
  }

  const chamar = useCallback(async <T,>(p: Promise<Resposta<T>>, o?: OpcoesErro): Promise<T | undefined> => {
    try {
      const r = await p
      if (r.ok) return r.valor
      erro(r.erro, o)
    } catch (e) {
      erro(textoDe(e), o)
    }
    return undefined
  }, [erro])
  const tentar = useCallback(async (p: Promise<Resposta<unknown>>, o?: OpcoesErro): Promise<boolean> => {
    try {
      const r = await p
      if (r.ok) return true
      erro(r.erro, o)
    } catch (e) {
      erro(textoDe(e), o)
    }
    return false
  }, [erro])
  const informar = useCallback((texto: string, acao?: AcaoAviso) => setAviso({ tipo: 'info', texto, acao }), [setAviso])
  const valor = useMemo(() => ({ chamar, tentar, informar }), [chamar, tentar, informar])

  return (
    <Contexto.Provider value={valor}>
      {children}
      {aviso?.tipo === 'info' && (
        <div key={aviso.n} className={`faixa-aviso info${aviso.saindo ? ' sai' : ''}`} role="status">
          <span>{aviso.texto}</span>
          {aviso.acao && <button type="button" className="btn peq" onClick={aviso.acao.aoClicar}>{aviso.acao.rotulo}</button>}
          <button type="button" aria-label="Fechar aviso" onClick={fechar}>×</button>
        </div>
      )}
      {/* erro: o que aconteceu, se algo se perdeu e o que fazer; o texto técnico fica escondido em "Detalhes" */}
      {aviso?.tipo === 'erro' && (
        <div key={aviso.n} className={`faixa-aviso erro${aviso.saindo ? ' sai' : ''}`} role="alert">
          <span className="ico" aria-hidden><CircleAlert /></span>
          <b className="titulo">{aviso.erro.titulo}</b>
          <button type="button" className="fechar-aviso" aria-label="Fechar aviso" onClick={fechar}>×</button>
          {aviso.erro.texto && <p>{aviso.erro.texto}</p>}
          {aviso.tentarDeNovo && (
            <div className="acoes-aviso">
              <button type="button" className="btn peq prim" onClick={() => { const f = aviso.tentarDeNovo; fechar(); f?.() }}>Tentar de novo</button>
            </div>
          )}
          {aviso.erro.detalhes && <details><summary>Detalhes</summary><code>{aviso.erro.detalhes}</code></details>}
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
