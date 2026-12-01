import type { Cliente, StatusOrcamento } from '@shared/orcamento'

/** Tela estreita (celular): as telas viram uma coluna só. */
export const ehCelular = (): boolean => window.matchMedia?.('(max-width: 640px)').matches === true

/** No celular a lista e o detalhe ficam um embaixo do outro: depois de escolher, desce até o detalhe. */
export function mostrarNoCelular(seletor: string): void {
  if (ehCelular()) requestAnimationFrame(() => document.querySelector(seletor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

/** Ctrl+F: foca e seleciona a busca da tela; com uma janela aberta, só a busca dela (sem busca, não faz nada). */
export function focarBusca(): void {
  const janelas = document.querySelectorAll('[role="dialog"]')
  const onde: ParentNode = janelas.length > 0 ? janelas[janelas.length - 1] : document
  const busca = onde.querySelector<HTMLInputElement>('input[type="search"]')
  busca?.focus()
  busca?.select()
}

export interface OpcoesAbrir { copiaVencida?: boolean; /** Novo orçamento já com este cliente. */ cliente?: Cliente }

/** Classe do selo de situação (`.st`) de cada status. */
export const CLASSE_ST: Record<StatusOrcamento, string> = { aguardando: '', producao: ' prod', entregue: ' ent', cancelado: ' canc' }
