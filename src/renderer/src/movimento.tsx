import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Sem animação: Windows com "reduzir animações" ligado (ou ambiente sem matchMedia, como os testes). */
export function semMovimento(): boolean {
  try { return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return true }
}

/** Valor da contagem no instante `t` (ms) de uma animação de `ms`: desacelera no fim (ease-out cúbico). */
export function contagem(de: number, para: number, t: number, ms: number): number {
  const p = Math.min(1, Math.max(0, t / ms))
  return p >= 1 ? para : de + (para - de) * (1 - (1 - p) ** 3)
}

/** Número que conta do valor anterior até o novo (do zero na primeira vez). Sem animação, já nasce no valor final. */
export function useContagem(alvo: number, ms = 650): number {
  const [mostrado, setMostrado] = useState(() => (semMovimento() ? alvo : 0))
  const atual = useRef(mostrado)
  useEffect(() => {
    const de = atual.current
    if (de === alvo) return
    if (semMovimento()) { atual.current = alvo; setMostrado(alvo); return }
    const t0 = performance.now()
    let quadro = 0
    const passo = (t: number): void => {
      const v = contagem(de, alvo, t - t0, ms)
      atual.current = v
      setMostrado(v)
      if (v !== alvo) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [alvo, ms])
  return mostrado
}

/** Mostra `valor` contando até ele; o texto final é exatamente `formatar(valor)`. */
export function Numero({ valor, formatar = String }: { valor: number; formatar?: (n: number) => string }): React.JSX.Element {
  const v = useContagem(valor)
  return <span className="numero">{formatar(v === valor ? valor : Math.round(v))}</span>
}

/**
 * Hodômetro: cada dígito gira na sua fita até o novo (mola). As colunas são casadas pela direita (centavos ficam no lugar)
 * e continuam as mesmas na tela quando o valor muda, senão a transição é cortada. Sem animação, só o texto.
 */
export function Rolante({ texto }: { texto: string }): React.JSX.Element {
  if (semMovimento()) return <span className="numero">{texto}</span>
  const cs = [...texto]
  return (
    <span className="rola">
      <span className="so-leitor">{texto}</span>
      <span className="rola-vis" aria-hidden>
        {cs.map((ch, k) => {
          const lugar = cs.length - k
          if (!/\d/.test(ch)) return <span key={`s${lugar}`} className="s">{ch}</span>
          return (
            <span key={`d${lugar}`} className="d">
              <span className="largura">0</span>
              <span className="fita" style={{ transform: `translateY(${-Number(ch) * 10}%)` }}>
                {'0123456789'.split('').map((x) => <span key={x}>{x}</span>)}
              </span>
            </span>
          )
        })}
      </span>
    </span>
  )
}

/**
 * Pílula que escorrega até o botão escolhido (aria-pressed="true" ou .ativo) dentro do contêiner.
 * Nasce no lugar, sem escorregar, na primeira vez e quando o contêiner fica visível; acompanha o tamanho.
 */
export function usePilula<T extends HTMLElement>(): React.RefObject<T | null> {
  const ref = useRef<T>(null)
  const posta = useRef(false)

  const colocar = (animar: boolean): void => {
    const g = ref.current
    if (!g || semMovimento()) return
    const alvo = g.querySelector<HTMLElement>('[aria-pressed="true"], button.ativo')
    let p = g.querySelector<HTMLElement>(':scope > .pilula')
    if (!alvo || alvo.offsetWidth === 0) { posta.current = false; if (p) p.style.opacity = '0'; return }
    if (!p) {
      p = document.createElement('span')
      p.className = 'pilula'
      p.setAttribute('aria-hidden', 'true')
      g.prepend(p)
    }
    const direto = !animar || !posta.current
    if (direto) p.style.transition = 'none'
    p.style.opacity = ''
    p.style.width = `${alvo.offsetWidth}px`
    p.style.height = `${alvo.offsetHeight}px`
    p.style.transform = `translate(${alvo.offsetLeft}px, ${alvo.offsetTop}px)`
    if (direto) { void p.offsetWidth; p.style.transition = '' }
    posta.current = true
  }

  // depois de cada desenho: o botão escolhido pode ter mudado (e o contêiner pode ter aparecido agora)
  const observador = useRef<{ ro: ResizeObserver; el: Element } | null>(null)
  useLayoutEffect(() => {
    colocar(true)
    const g = ref.current
    if (observador.current?.el === g) return
    observador.current?.ro.disconnect()
    observador.current = null
    if (!g || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => colocar(false))
    ro.observe(g)
    observador.current = { ro, el: g }
  })
  useEffect(() => () => { observador.current?.ro.disconnect(); observador.current = null }, [])
  return ref
}
