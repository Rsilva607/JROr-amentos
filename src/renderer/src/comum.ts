import type { Cliente, StatusOrcamento } from '@shared/orcamento'

/** Tela estreita (celular): as telas viram uma coluna só. */
export const ehCelular = (): boolean => window.matchMedia?.('(max-width: 640px)').matches === true

/** No celular a lista e o detalhe ficam um embaixo do outro: depois de escolher, desce até o detalhe. */
export function mostrarNoCelular(seletor: string): void {
  if (ehCelular()) requestAnimationFrame(() => document.querySelector(seletor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

export interface OpcoesAbrir { copiaVencida?: boolean; /** Novo orçamento já com este cliente. */ cliente?: Cliente }

/** Classe do selo de situação (`.st`) de cada status. */
export const CLASSE_ST: Record<StatusOrcamento, string> = { aguardando: '', producao: ' prod', entregue: ' ent', cancelado: ' canc' }
