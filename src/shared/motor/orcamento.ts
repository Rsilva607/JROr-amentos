import type { Centavos, Config, Produto } from './tipos'

export interface OpcoesTotais { desconto: { tipo: 'reais' | 'pct'; valor: number } | null; aplicarMinimo: boolean; entradaPct: number }
export interface Totais { subtotal: Centavos; desconto: Centavos; ajusteMinimo: Centavos; total: Centavos; entrada: Centavos; restante: Centavos; minimoAplicado: boolean }

const ENTRADA_PADRAO = 50

function valorDesconto(subtotal: Centavos, desconto: OpcoesTotais['desconto']): Centavos {
  if (!desconto || desconto.valor <= 0) return 0
  const bruto = desconto.tipo === 'pct' ? Math.round((subtotal * desconto.valor) / 100) : desconto.valor
  return Math.min(bruto, subtotal)
}

/** Subtotal → desconto → mínimo → entrada → restante. */
export function calcularTotais(totaisItens: Centavos[], op: OpcoesTotais, config: Config): Totais {
  const subtotal = totaisItens.reduce((soma, v) => soma + v, 0)
  const desconto = valorDesconto(subtotal, op.desconto)
  const comDesconto = subtotal - desconto

  const abaixoDoMinimo = op.aplicarMinimo && comDesconto > 0 && comDesconto < config.valorMinimo
  const ajusteMinimo = abaixoDoMinimo ? config.valorMinimo - comDesconto : 0
  const total = comDesconto + ajusteMinimo

  const entrada = Math.round((total * op.entradaPct) / 100)
  const restante = total - entrada
  return { subtotal, desconto, ajusteMinimo, total, entrada, restante, minimoAplicado: abaixoDoMinimo }
}

/** Maior entradaPct entre os produtos; sem produtos, 50. */
export function entradaPadrao(produtos: Produto[]): number {
  if (produtos.length === 0) return ENTRADA_PADRAO
  return Math.max(...produtos.map((p) => p.entradaPct))
}
