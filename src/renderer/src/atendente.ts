const CHAVE_ATENDENTE = 'jr.atendente'

/** Atendente escolhido por último neste computador. */
export function atendenteLembrado(): string | null {
  try { return localStorage.getItem(CHAVE_ATENDENTE) } catch { return null }
}
export function lembrarAtendente(nome: string): void {
  try { localStorage.setItem(CHAVE_ATENDENTE, nome) } catch { /* sem armazenamento: segue sem lembrar */ }
}
