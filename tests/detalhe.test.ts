import { describe, expect, test } from 'vitest'
import { aproveitamentoPct, custoAcabamento, fracaoChapa, linhasDetalhe, precoPorM2, porcentagem, quantidadeLinha, textoEncaixe, textoMaoDeObra } from '../src/shared/detalhe'
import type { ItemCalculado, ItemEntrada } from '../src/shared/motor/item'
import type { ItemOrcamento } from '../src/shared/orcamento'

const mat = { id: 7, nome: 'Chapa PVC', categoria: 'PVC', tipo: 'chapa', custoCompra: 28800, qtdCompra: 3, larguraCm: 200, alturaCm: 100, perdaPct: 0, lotes: [], ativo: true, estimado: false }
function item(extra: Record<string, unknown> = {}, enc: unknown = { tipo: 'chapa', material: mat, resultado: { porChapa: 6, chapasFracao: 2 / 3, chapasInteiras: 1, girada: false, chapasPorPeca: 1, aviso: null, desenho: [] } }): ItemOrcamento {
  return {
    chave: 'x', produtoNome: null, origem: 'propria', descricao: 'Placa', ocultarUnitario: false,
    entrada: { quantidade: 4, larguraCm: 60, alturaCm: 40 },
    calculado: {
      linhas: [{ rotulo: 'Chapa PVC', materialId: 7, quantidade: 2 / 3, unidade: 'chapa', custo: 6400 }],
      material: 6400, maoDeObraPct: 164, maoDeObra: 10496, instalacao: 0, arte: 0, ajustadoManualmente: false, encaixe: enc, ...extra,
    },
  } as unknown as ItemOrcamento
}

describe('detalhe', () => {
  test('encaixe: X de Y peças e aproveitamento', () => {
    expect(textoEncaixe(item())).toBe('4 de 6 peças na chapa · aproveitamento 72%')
  })
  test('sem encaixe ou bobina: null', () => {
    expect(textoEncaixe(item({}, null))).toBeNull()
    expect(textoEncaixe(item({ encaixe: undefined }))).toBeNull()
    expect(textoEncaixe(item({}, { tipo: 'bobina', material: mat, resultado: {} }))).toBeNull()
  })
  test('linha: quantidade × unitário e encaixe na linha do material do encaixe', () => {
    const [l] = linhasDetalhe(item())
    expect(l.valor).toBe(6400)
    expect(l.calculo).toBe('4 de 6 peças na chapa · aproveitamento 72% · 2/3 de chapa × R$ 96,00')
  })
  test('fração da chapa: simplificada, com chapas inteiras e números inteiros', () => {
    expect(fracaoChapa(4, 6)).toBe('2/3 de chapa')
    expect(fracaoChapa(1, 4)).toBe('1/4 de chapa')
    expect(fracaoChapa(10, 6)).toBe('1 e 2/3 chapas')
    expect(fracaoChapa(6, 6)).toBe('1 chapa')
    expect(fracaoChapa(12, 6)).toBe('2 chapas')
  })
  test('quantidade da linha: sem encaixe ou peça maior que a chapa fica o número; outras unidades não mudam', () => {
    const l = { rotulo: 'Chapa PVC', materialId: 7, quantidade: 2 / 3, unidade: 'chapa', custo: 6400 }
    const enc = item().calculado.encaixe
    expect(quantidadeLinha(l, enc)).toBe('2/3 de chapa')
    expect(quantidadeLinha({ ...l, quantidade: 1 }, enc)).toBe('1 chapa')
    expect(quantidadeLinha(l, null)).toBe('0,667 chapa')
    expect(quantidadeLinha(l, undefined)).toBe('0,667 chapa')
    expect(quantidadeLinha({ ...l, quantidade: 2 }, { ...enc!, resultado: { ...enc!.resultado, porChapa: 0 } })).toBe('2 chapa')
    expect(quantidadeLinha({ ...l, unidade: 'm²', quantidade: 0.24 }, enc)).toBe('0,24 m²')
    expect(quantidadeLinha({ ...l, materialId: 9 }, enc)).toBe('0,667 chapa')
  })
  test('linha do terceirizado: rótulo com o fornecedor e "cobrado pelo fornecedor", sem quantidade × unitário', () => {
    const [l] = linhasDetalhe(item({ linhas: [{ rotulo: 'Terceirizado · Lonas MS', materialId: null, quantidade: 1, unidade: 'un', custo: 10000, terceirizado: true }] }))
    expect(l).toEqual({ rotulo: 'Terceirizado · Lonas MS', calculo: 'cobrado pelo fornecedor', valor: 10000 })
  })
  test('orçamento antigo sem linhas: lista vazia', () => {
    expect(linhasDetalhe(item({ linhas: undefined }))).toEqual([])
  })
  test('mão de obra: % ou preço digitado', () => {
    expect(textoMaoDeObra(item())).toBe('164% sobre o material')
    expect(textoMaoDeObra(item({ ajustadoManualmente: true }))).toBe('preço digitado · equivale a 164%')
    expect(textoMaoDeObra(item({ maoDeObraPct: undefined }))).toBe('')
  })
  test('porcentagem', () => {
    expect(porcentagem(34412, 58000)).toBe('59%')
    expect(porcentagem(1, 0)).toBe('0%')
  })
  test('custo do acabamento: soma das linhas sem material com o nome; não escolhido = null', () => {
    const calc = { linhas: [
      { rotulo: 'Vinil', materialId: 3, quantidade: 1.52, unidade: 'm²', custo: 5776 },
      { rotulo: 'Laminação brilho', materialId: null, quantidade: 1.52, unidade: 'm²', custo: 2736 },
    ] } as unknown as ItemCalculado
    expect(custoAcabamento(calc, 'Laminação brilho')).toBe(2736)
    expect(custoAcabamento(calc, 'Aplicação')).toBeNull()
    expect(custoAcabamento(calc, 'Vinil')).toBeNull()
  })
  test('preço por m²: total ÷ área total; sem medida, sem quantidade ou sem preço = null', () => {
    const e = { quantidade: 1, larguraCm: 70, alturaCm: 100 } as ItemEntrada
    expect(precoPorM2(e, 25000)).toBe(35714)
    expect(precoPorM2({ ...e, quantidade: 4, larguraCm: 60, alturaCm: 40 }, 24000)).toBe(25000)
    expect(precoPorM2({ ...e, larguraCm: null }, 25000)).toBeNull()
    expect(precoPorM2({ ...e, quantidade: 0 }, 25000)).toBeNull()
    expect(precoPorM2(e, null)).toBeNull()
  })
  test('aproveitamento: 4 peças 70×50 em bobina de 152 cm com 1 m = 92%; sem medida = null', () => {
    const bob = { ...mat, tipo: 'bobina', larguraCm: 152, alturaCm: null }
    const enc = { tipo: 'bobina', material: bob, resultado: { comprimentoCm: 100 } } as unknown as NonNullable<ItemCalculado['encaixe']>
    const e = { quantidade: 4, larguraCm: 70, alturaCm: 50 } as ItemEntrada
    expect(aproveitamentoPct(e, enc)).toBe(92)
    expect(aproveitamentoPct({ ...e, larguraCm: null }, enc)).toBeNull()
    const chapa = { tipo: 'chapa', material: mat, resultado: { chapasFracao: 2 / 3 } } as unknown as NonNullable<ItemCalculado['encaixe']>
    expect(aproveitamentoPct({ ...e, larguraCm: 60, alturaCm: 40 }, chapa)).toBe(72)
    const folha = { tipo: 'folha', material: { ...mat, larguraCm: 33, alturaCm: 48 }, resultado: { folhas: 9 } } as unknown as NonNullable<ItemCalculado['encaixe']>
    expect(aproveitamentoPct({ ...e, quantidade: 100, larguraCm: 9, alturaCm: 5 }, folha)).toBe(32)
  })
})
