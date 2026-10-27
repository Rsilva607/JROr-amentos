import { describe, it, expect } from 'vitest'
import { calcularTotais, entradaPadrao } from '@shared/motor/orcamento'
import { prod } from './fixtures/cadastro'

const cfg = { valorMinimo: 5000, passoArredondamento: 100 }

describe('calcularTotais', () => {
  it('soma subtotal e calcula entrada e restante', () => {
    expect(calcularTotais([190000, 58500], { desconto: null, aplicarMinimo: true, entradaPct: 70 }, cfg))
      .toMatchObject({ subtotal: 248500, total: 248500, entrada: 173950, restante: 74550 })
  })

  it('aplica o mínimo quando o total fica abaixo do valor mínimo', () => {
    expect(calcularTotais([2000], { desconto: null, aplicarMinimo: true, entradaPct: 50 }, cfg))
      .toMatchObject({ total: 5000, ajusteMinimo: 3000, minimoAplicado: true })
  })

  it('não aplica o mínimo quando o total já atinge o valor mínimo', () => {
    expect(calcularTotais([2000, 20000], { desconto: null, aplicarMinimo: true, entradaPct: 50 }, cfg))
      .toMatchObject({ total: 22000, ajusteMinimo: 0, minimoAplicado: false })
  })

  it('não aplica o mínimo quando aplicarMinimo é falso', () => {
    expect(calcularTotais([2000], { desconto: null, aplicarMinimo: false, entradaPct: 50 }, cfg).total).toBe(2000)
  })

  it('desconto percentual sobre o subtotal', () => {
    expect(calcularTotais([10000], { desconto: { tipo: 'pct', valor: 10 }, aplicarMinimo: true, entradaPct: 50 }, cfg))
      .toMatchObject({ desconto: 1000, total: 9000 })
  })

  it('desconto em reais (valor em centavos)', () => {
    expect(calcularTotais([10000], { desconto: { tipo: 'reais', valor: 1500 }, aplicarMinimo: false, entradaPct: 50 }, cfg))
      .toMatchObject({ desconto: 1500, total: 8500 })
  })

  it('desconto maior que o subtotal é limitado ao subtotal, total zero e sem mínimo', () => {
    expect(calcularTotais([10000], { desconto: { tipo: 'reais', valor: 15000 }, aplicarMinimo: true, entradaPct: 50 }, cfg))
      .toMatchObject({ subtotal: 10000, desconto: 10000, total: 0, ajusteMinimo: 0, minimoAplicado: false, entrada: 0, restante: 0 })
  })

  it('desconto negativo é tratado como zero', () => {
    expect(calcularTotais([10000], { desconto: { tipo: 'reais', valor: -500 }, aplicarMinimo: false, entradaPct: 50 }, cfg))
      .toMatchObject({ desconto: 0, total: 10000 })
  })

  it('sem itens o total é zero e não aplica mínimo', () => {
    expect(calcularTotais([], { desconto: null, aplicarMinimo: true, entradaPct: 50 }, cfg))
      .toMatchObject({ subtotal: 0, total: 0, minimoAplicado: false })
  })
})

describe('entradaPadrao', () => {
  it('usa a maior entradaPct entre os produtos', () => {
    const produtos = [prod(1, 'A', [], { entradaPct: 50 }), prod(2, 'B', [], { entradaPct: 70 })]
    expect(entradaPadrao(produtos)).toBe(70)
  })

  it('sem produtos usa 50', () => {
    expect(entradaPadrao([])).toBe(50)
  })
})
