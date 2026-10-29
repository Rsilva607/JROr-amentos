export type Tema = 'claro' | 'escuro' | 'sistema'
const CHAVE_TEMA = 'jr.tema'

/** Tema escolhido neste computador (padrão: claro). */
export function temaEscolhido(): Tema {
  try {
    const t = localStorage.getItem(CHAVE_TEMA)
    return t === 'escuro' || t === 'sistema' ? t : 'claro'
  } catch { return 'claro' }
}

const escuroNoWindows = (): boolean => {
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches } catch { return false }
}

function pintar(t: Tema): void {
  document.documentElement.dataset.tema = t === 'escuro' || (t === 'sistema' && escuroNoWindows()) ? 'escuro' : 'claro'
}

let ouvindo = false
/** Põe o tema na página e na barra de título; em "Igual ao Windows", acompanha quando o Windows troca. */
export function aplicarTema(t: Tema = temaEscolhido()): void {
  window.sistema?.definirTema?.(t)
  pintar(t)
  if (ouvindo || typeof window.matchMedia !== 'function') return
  ouvindo = true
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => pintar(temaEscolhido()))
}

export function escolherTema(t: Tema): void {
  try { localStorage.setItem(CHAVE_TEMA, t) } catch { /* sem armazenamento: vale até fechar */ }
  aplicarTema(t)
}
