import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Resposta } from '@shared/api'
import { traduzirErro } from '@shared/erros'
import type { ErroAmigavel } from '@shared/erros'
import { semMovimento } from './movimento'

export interface AcaoAviso { rotulo: string; aoClicar: () => void }

/** Opções de `chamar`/`tentar`: botão "Tentar de novo" no aviso e se a falha foi só de leitura (nada se perdeu). */
export interface OpcoesErro { tentarDeNovo?: () => void; leitura?: boolean }

/** ok = verde (deu certo), info = azul, atencao = amarelo (confira algo). Erro vem só de `chamar`/`tentar`. */
export type TipoAviso = 'ok' | 'info' | 'atencao'

interface Ctx {
  /** Desembrulha a resposta; em erro mostra o aviso e devolve undefined (nunca rejeita). */
  chamar: <T>(p: Promise<Resposta<T>>, opcoes?: OpcoesErro) => Promise<T | undefined>
  /** Para chamadas sem retorno (void): true se deu certo; em erro mostra o aviso e devolve false. */
  tentar: (p: Promise<Resposta<unknown>>, opcoes?: OpcoesErro) => Promise<boolean>
  /** Aviso azul (o mesmo que `avisar('info', texto, { acao })`). */
  informar: (texto: string, acao?: AcaoAviso) => void
  /** Aviso de um tipo, com texto menor e botão de ação opcionais; some sozinho em ~6 s. */
  avisar: (tipo: TipoAviso, titulo: string, opcoes?: { texto?: string; acao?: AcaoAviso }) => void
}

type Aviso =
  | { tipo: TipoAviso; titulo: string; texto?: string; acao?: AcaoAviso }
  | { tipo: 'erro'; erro: ErroAmigavel; tentarDeNovo?: () => void }
type NaTela = Aviso & { n: number; saindo?: boolean }

/** Quanto tempo o aviso que não é erro fica na tela (pausa com o mouse em cima ou com o foco dentro). */
export const TEMPO_AVISO = 6000
const MAXIMO = 3

const Contexto = createContext<Ctx | null>(null)
const textoDe = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Tira o aviso n: deslizando (fica com "sai" até a animação acabar) ou, sem animação, na hora. */
const tirar = (l: NaTela[], n: number): NaTela[] =>
  semMovimento() ? l.filter((a) => a.n !== n) : l.map((a) => (a.n === n ? { ...a, saindo: true } : a))

const ICONES: Record<Aviso['tipo'], string> = {
  ok: 'M5 12.5 10 17 19 7', erro: 'M7 7l10 10M17 7 7 17', info: 'M12 11v6M12 7.5v.01', atencao: 'M12 7v6M12 17v.01',
}

export function AvisoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [avisos, setAvisos] = useState<NaTela[]>([])
  const contador = useRef(0)
  // cada aviso novo ganha um número; no máximo 3 na tela: o mais velho sai (os que já estão saindo não contam)
  const mostrar = useCallback((a: Aviso) => {
    const n = ++contador.current
    setAvisos((l) => {
      const ficam = l.filter((x) => !x.saindo)
      // um erro (com "Tentar de novo") não é empurrado para fora por avisos que somem sozinhos
      const sai = ficam.find((x) => x.tipo !== 'erro') ?? ficam[0]
      return [...(ficam.length >= MAXIMO ? tirar(l, sai.n) : l), { ...a, n }]
    })
  }, [])
  const fechar = useCallback((n: number) => setAvisos((l) => tirar(l, n)), [])
  // os que estão saindo deixam a tela quando a animação de saída termina
  useEffect(() => {
    if (!avisos.some((a) => a.saindo)) return
    const t = setTimeout(() => setAvisos((l) => l.filter((a) => !a.saindo)), 220)
    return () => clearTimeout(t)
  }, [avisos])

  const erro = useCallback((bruto: string, o: OpcoesErro = {}) => {
    mostrar({ tipo: 'erro', erro: traduzirErro(bruto, { leitura: o.leitura }), tentarDeNovo: o.tentarDeNovo })
  }, [mostrar])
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
  const avisar = useCallback((tipo: TipoAviso, titulo: string, o: { texto?: string; acao?: AcaoAviso } = {}) => {
    mostrar({ tipo, titulo, texto: o.texto, acao: o.acao })
  }, [mostrar])
  const informar = useCallback((texto: string, acao?: AcaoAviso) => avisar('info', texto, { acao }), [avisar])
  const valor = useMemo(() => ({ chamar, tentar, informar, avisar }), [chamar, tentar, informar, avisar])

  return (
    <Contexto.Provider value={valor}>
      {children}
      <div className="pilha-avisos">
        {avisos.map((a) => <CartaoAviso key={a.n} aviso={a} fechar={() => fechar(a.n)} />)}
      </div>
    </Contexto.Provider>
  )
}

/** Cartão do aviso: fio colorido à esquerda, ícone redondo, título, texto, ação e fechar; o de erro esconde o texto técnico em "Detalhes". */
function CartaoAviso({ aviso: a, fechar }: { aviso: NaTela; fechar: () => void }): React.JSX.Element {
  const erro = a.tipo === 'erro'
  // some sozinho (menos o erro); mouse em cima ou foco dentro pausam o tempo que falta
  const resta = useRef(TEMPO_AVISO)
  const desde = useRef(0)
  const pausas = useRef(0)
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fecharRef = useRef(fechar)
  fecharRef.current = fechar
  const seguir = (): void => { desde.current = Date.now(); relogio.current = setTimeout(() => fecharRef.current(), resta.current) }
  useEffect(() => {
    if (!erro) seguir()
    return () => clearTimeout(relogio.current)
  }, [erro])
  const pausa = (entra: boolean) => (): void => {
    if (erro) return
    pausas.current += entra ? 1 : -1
    if (entra && pausas.current === 1) { clearTimeout(relogio.current); resta.current -= Date.now() - desde.current }
    else if (!entra && pausas.current === 0) seguir()
  }

  const acao = erro
    ? a.tentarDeNovo && { rotulo: 'Tentar de novo', aoClicar: a.tentarDeNovo }
    : a.acao
  return (
    <div className={`faixa-aviso ${a.tipo}${a.saindo ? ' sai' : ''}`} role={erro ? 'alert' : 'status'}
      onMouseEnter={pausa(true)} onMouseLeave={pausa(false)} onFocus={pausa(true)} onBlur={pausa(false)}>
      <span className="ico" aria-hidden><svg viewBox="0 0 24 24"><path d={ICONES[a.tipo]} /></svg></span>
      <b className="titulo">{erro ? a.erro.titulo : a.titulo}</b>
      <button type="button" className="fechar-aviso" aria-label="Fechar aviso" onClick={fechar}>×</button>
      {(erro ? a.erro.texto : a.texto) && <p>{erro ? a.erro.texto : a.texto}</p>}
      {acao && (
        <div className="acoes-aviso">
          <button type="button" className={`btn peq${erro ? ' prim' : ''}`} onClick={() => { fechar(); acao.aoClicar() }}>{acao.rotulo}</button>
        </div>
      )}
      {erro && a.erro.detalhes && <details><summary>Detalhes</summary><code>{a.erro.detalhes}</code></details>}
      {!erro && <i className="tempo" aria-hidden />}
    </div>
  )
}

export function useAviso(): Ctx {
  const c = useContext(Contexto)
  if (!c) throw new Error('AvisoProvider ausente')
  return c
}
