const CHAVE_MENU = 'jr.menu'

/** Menu lateral recolhido neste computador? (padrão: aberto) */
export function menuRecolhido(): boolean {
  try { return localStorage.getItem(CHAVE_MENU) === 'recolhido' } catch { return false }
}
export function lembrarMenu(recolhido: boolean): void {
  try { localStorage.setItem(CHAVE_MENU, recolhido ? 'recolhido' : 'aberto') } catch { /* sem armazenamento: vale até fechar */ }
}
