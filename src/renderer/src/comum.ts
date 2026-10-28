import type { Cliente, StatusOrcamento } from '@shared/orcamento'

export interface OpcoesAbrir { copiaVencida?: boolean; /** Novo orçamento já com este cliente. */ cliente?: Cliente }

/** Classe do selo de situação (`.st`) de cada status. */
export const CLASSE_ST: Record<StatusOrcamento, string> = { aguardando: '', producao: ' prod', entregue: ' ent', cancelado: ' canc' }
