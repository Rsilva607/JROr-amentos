import { describe, expect, test } from 'vitest'
import { linhasDetalhe, porcentagem, textoEncaixe, textoMaoDeObra } from '../src/shared/detalhe'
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
    expect(l.calculo).toBe('4 de 6 peças na chapa · aproveitamento 72% · 0,667 chapa × R$ 96,00')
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
})
