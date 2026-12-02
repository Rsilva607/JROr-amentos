import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { semMovimento } from '../movimento'

/* Botões animados aprovados pelo dono em 30/11/2026 (.superpowers/prototipo/botoes/prototipo-botoes-juntos.html). */

/** "Ponto final": ponto magenta no fim do rótulo; com o mouse (ou foco) ele corre até o início e a tinta enche o botão. */
export function BotaoPonto({ children, className, ...resto }: ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button type="button" {...resto} className={`btn prim ponto${className ? ` ${className}` : ''}`}>
      <span className="rotulo">{children}</span>
      <span className="tinta" aria-hidden>{children}</span>
    </button>
  )
}

// ---------- "Cancelar pedido" pegando fogo ----------
const FORMAS = [
  ['M10 0C11 7 19 13 19 23C19 31 15 36 10 36C5 36 1 31 1 23C1 17 5 14 6 8C8 11 9 9 10 0Z',
    'M10 9C11.5 15 16 18 16 25C16 31 13 34 10 34C7 34 4 31 4 25C4 20 8 17 10 9Z',
    'M10 18C11 22 13.5 24.5 13.5 28C13.5 31.5 12 33 10 33C8 33 6.5 31.5 6.5 28C6.5 24.5 9 22 10 18Z'],
  ['M11 0C10 6 18 11 19 21C20 30 15 36 10 36C4 36 0 31 1 24C2 18 6 16 6 10C8 13 10 11 11 0Z',
    'M11 10C11 15 16 19 15.5 25.5C15 31 12.5 34 10 34C7 34 4.5 31 5 26C5.5 21 9.5 18 11 10Z',
    'M10.5 19C11 23 13.5 25 13 28.5C12.5 31.5 11.5 33 10 33C8 33 7 31 7.2 28.5C7.5 25 10 23 10.5 19Z'],
  ['M8 2C9 8 12 9 14 4C15 10 19 15 19 23C19 31 15 36 10 36C5 36 1 31 1 23C1 15 7 11 8 2Z',
    'M9 11C10 16 13 15 13.5 13C15 18 16 21 16 25.5C16 31 13 34 10 34C7 34 4 31 4 25.5C4 20 8 17 9 11Z',
    'M10 18C11 22 13.5 24.5 13.5 28C13.5 31.5 12 33 10 33C8 33 6.5 31.5 6.5 28C6.5 24.5 9 22 10 18Z'],
]
// [posição %, atraso s, escala, tremor s, balanço s, subida s, forma]: cada chama com o seu ritmo
const CHAMAS = [[-8, 0, .85, .23, 1.1, .85, 0], [8, .09, 1.05, .31, .9, .95, 2], [25, .03, .9, .19, 1.3, .9, 1],
  [42, .12, 1.15, .27, 1.0, 1.0, 0], [58, .05, .95, .21, 1.2, .88, 2], [76, .1, .8, .29, .95, .92, 1]] as const
const LINGUAS = [[18, 0, -4], [47, .25, 5], [70, .12, -6]] as const
const BRASAS = [[12, 0, 1.4, -6], [27, .55, 1.7, 5], [41, .2, 1.3, -3], [55, .9, 1.6, 8], [68, .35, 1.5, -7], [84, .7, 1.8, 4]] as const
const css = (v: Record<string, string>): CSSProperties => v as CSSProperties

/** Tempo da queima: o status só muda depois dela. */
export const TEMPO_QUEIMA = 1600

/** Vermelho em repouso; com o mouse pega fogo (chamas, brasas). `queimando`: o botão queima de baixo para cima e some. */
export function BotaoFogo({ queimando, onClick, children }: { queimando: boolean; onClick: () => void; children: ReactNode }): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null)
  // a altura entra na conta da borda que sobe
  useLayoutEffect(() => { if (queimando && ref.current) ref.current.style.setProperty('--h', `${ref.current.offsetHeight}px`) }, [queimando])
  return (
    <button ref={ref} type="button" className={`fogo${queimando ? ' queimando' : ''}`} onClick={onClick} aria-disabled={queimando || undefined}>
      <span className="chamas" aria-hidden>
        {CHAMAS.map(([x, a, s, t, b, v, f], i) => (
          <svg key={i} className="labareda" viewBox="0 0 20 36" style={css({ '--x': `${x}%`, '--a': `${a}s`, '--s': `${s}`, '--t': `${t}s`, '--b': `${b}s`, '--v': `${v}s` })}>
            <g className="balanco"><g className="tremor">
              <path fill="#e8380d" d={FORMAS[f][0]} /><path fill="#ff8a00" d={FORMAS[f][1]} />
              <g className="nucleo"><path fill="#ffd23f" d={FORMAS[f][2]} /></g>
            </g></g>
          </svg>
        ))}
        {LINGUAS.map(([x, a, lx], i) => (
          <svg key={`l${i}`} className="lingua" viewBox="0 0 20 36" style={css({ '--x': `${x}%`, '--a': `${a}s`, '--lx': `${lx}px` })}><path fill="#ff8a00" d={FORMAS[0][1]} /></svg>
        ))}
      </span>
      <span className="corpo"><span className="rotulo">{children}</span></span>
      <span className="brasas" aria-hidden>
        {BRASAS.map(([x, a, d, dx], i) => <i key={i} style={css({ '--x': `${x}%`, '--a': `${a}s`, '--d': `${d}s`, '--dx2': `${dx}px` })} />)}
      </span>
    </button>
  )
}

// ---------- botões que mostram o andamento (WhatsApp e PDFs) ----------
export type Andamento = 'pronto' | 'saindo' | 'trabalhando' | 'feito' | 'voltando'
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
/** Tempos do andamento (ms): quanto dura cada fase. */
export const TEMPOS = { minimo: 1100, feito: 1400, volta: 450 }

/**
 * pronto → saindo → trabalhando → feito (✓) → voltando → pronto. A tarefa começa na hora (junto com a saída) e
 * devolve true quando deu certo; false (erro, "Salvar como" cancelado) volta direto ao normal, sem ✓.
 * `rodar` termina quando a tarefa termina; o fim da animação continua sozinho. Sem animação, só marca ocupado.
 */
export function useAndamento(saida = 350): { estado: Andamento; ocupado: boolean; rodar: (tarefa: () => Promise<boolean>) => Promise<void> } {
  const [estado, setEstado] = useState<Andamento>('pronto')
  const [ocupado, setOcupado] = useState(false)
  const rodando = useRef(false)
  const rodar = useCallback(async (tarefa: () => Promise<boolean>): Promise<void> => {
    if (rodando.current) return
    rodando.current = true
    setOcupado(true)
    const animar = !semMovimento()
    const inicio = Date.now()
    const feito = tarefa().catch(() => false)
    if (!animar) {
      try { await feito } finally { rodando.current = false; setOcupado(false) }
      return
    }
    setEstado('saindo')
    void (async () => {
      await espera(saida)
      setEstado('trabalhando')
      const ok = await feito
      if (ok) {
        await espera(Math.max(0, TEMPOS.minimo - (Date.now() - inicio))) // sempre dá tempo de ver a animação
        setEstado('feito')
        await espera(TEMPOS.feito)
      }
      setEstado('voltando')
      await espera(TEMPOS.volta)
      setEstado('pronto')
      rodando.current = false
      setOcupado(false)
    })()
    await feito
  }, [saida])
  return { estado, ocupado, rodar }
}

/** Rótulos empilhados: o botão fica com a largura do maior e não "pula" quando o texto troca. */
function Rotulos({ estado, pronto, trabalhando, feito }: { estado: Andamento; pronto: ReactNode; trabalhando: string; feito: string }): React.JSX.Element {
  const qual = estado === 'saindo' || estado === 'trabalhando' ? 1 : estado === 'feito' ? 2 : 0
  return (
    <>
      <span className="rotulos">
        {[pronto, trabalhando, feito].map((r, i) => <span key={i} className={`rotulo${i === qual ? ' vis' : ''}`} aria-hidden={i !== qual || undefined}>{r}</span>)}
      </span>
      {/* leitor de tela: avisa "Enviando…" / "Enviado" */}
      <span className="so-leitor" aria-live="polite">{qual === 0 ? '' : qual === 1 ? trabalhando : feito}</span>
    </>
  )
}

const Check = (): React.JSX.Element => <svg className="check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>

/** WhatsApp: o aviãozinho decola com rastro, pontinhos enquanto envia, ✓ "Enviado" e o avião volta por baixo. */
export function BotaoEnvio({ estado, ocupado, onClick }: { estado: Andamento; ocupado: boolean; onClick: () => void }): React.JSX.Element {
  return (
    <button type="button" className="btn envio" data-estado={estado} aria-busy={ocupado || undefined} onClick={onClick}>
      <span className="icone" aria-hidden>
        <svg className="rastro" viewBox="0 0 16 16"><path d="M8 8 L46 -30" /></svg>
        <svg className="aviao" viewBox="0 0 24 24"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" /><path d="m21.854 2.147-10.94 10.939" /></svg>
        <span className="pontos"><i /><i /><i /></span>
        <Check />
      </span>
      <Rotulos estado={estado} pronto="WhatsApp" trabalhando="Enviando…" feito="Enviado" />
    </button>
  )
}

/** PDF: o documento afunda na impressora, sai a folha com as linhas em ciano, magenta e preto, ✓ e o documento volta. */
export function BotaoImpressao({ estado, ocupado, onClick, rotulo, kbd, feito }: {
  estado: Andamento; ocupado: boolean; onClick: () => void; rotulo: string; kbd: string; feito: string
}): React.JSX.Element {
  return (
    <button type="button" className="btn impressao" data-estado={estado} aria-busy={ocupado || undefined} onClick={onClick}>
      <span className="icone" aria-hidden>
        <svg className="doc" viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="M10 9H8" /><path d="M16 13H8" /><path d="M16 17H8" /></svg>
        <span className="saida"><span className="folha"><i /><i /><i /></span></span>
        <span className="fenda" />
        <Check />
      </span>
      <Rotulos estado={estado} pronto={<>{rotulo} <span className="kbd">{kbd}</span></>} trabalhando="Gerando…" feito={feito} />
    </button>
  )
}
