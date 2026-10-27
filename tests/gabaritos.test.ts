import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, test } from 'vitest'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { calcularTotais } from '@shared/motor/orcamento'
import { seedParaCadastro } from '@shared/seed'
import type { SeedJson } from '@shared/seed'

const json = JSON.parse(readFileSync(resolve(__dirname, '../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(json)

const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
const idPorNome = (nome: string): number => {
  const p = [...cad.produtos.values()].find((x) => x.nome === nome)
  if (!p) throw new Error(`Produto não encontrado no seed: ${nome}`)
  return p.id
}
const g = (nome: string, e: Partial<ItemEntrada>) => calcularItem({ ...vazio, produtoId: idPorNome(nome), ...e }, cad).total
const opc = { desconto: null, aplicarMinimo: true, entradaPct: 70 }

describe('gabaritos (spec seção 6)', () => {
  test('1 cartão 4x0 1000', () => expect(g('Cartão 4x0', { quantidade: 1000, loteQtd: 1000 })).toBe(12000))
  test('2 cartão 4x4 1000', () => expect(g('Cartão 4x4', { quantidade: 1000, loteQtd: 1000 })).toBe(13000))
  test('3 camiseta MC 38', () => expect(g('Camiseta sublimação manga curta', { quantidade: 38 })).toBe(190000))
  test('4 camiseta ML 9', () => expect(g('Camiseta sublimação manga longa', { quantidade: 9 })).toBe(58500))
  test('5 totais camisetas', () =>
    expect(calcularTotais([190000, 58500], opc, cad.config)).toMatchObject({ entrada: 173950, restante: 74550 }))
  test('6 placa PVC 60x40', () => expect(g('Placa PVC + adesivo impresso', { quantidade: 1, larguraCm: 60, alturaCm: 40 })).toBe(6000))
  test('7 cavalete 70x100', () => expect(g('Cavalete', { quantidade: 1, larguraCm: 70, alturaCm: 100 })).toBe(25000))
  test('8 cartão Canon 100', () => expect(g('Cartão de visita (Canon)', { quantidade: 100, larguraCm: 9, alturaCm: 5 })).toBe(8000))
  test('9 adesivo contorno 50', () =>
    expect(g('Adesivo com corte de contorno (Canon)', { quantidade: 50, larguraCm: 6, alturaCm: 6 })).toBe(6000))
  test('10 mínimo aplicado', () => {
    const t = calcularTotais([2000], opc, cad.config)
    expect(t.total).toBe(5000); expect(t.minimoAplicado).toBe(true)
  })
  test('11 mínimo não aplicado', () => {
    const t = calcularTotais([2000, 20000], opc, cad.config)
    expect(t.total).toBe(22000); expect(t.minimoAplicado).toBe(false)
  })
  test('receita painel 300x100', () =>
    expect(calcularItem({ ...vazio, produtoId: idPorNome('Painel'), quantidade: 1, larguraCm: 300, alturaCm: 100 }, cad).material).toBe(18237))
})

describe('integridade do seed', () => {
  const unicos = (ids: number[]) => new Set(ids).size === ids.length
  test('ids únicos', () => {
    expect(unicos(json.materiais.map((m) => m.id))).toBe(true)
    expect(unicos(json.acabamentos.map((a) => a.id))).toBe(true)
    expect(unicos(json.produtos.map((p) => p.id))).toBe(true)
    expect(unicos(json.fornecedores.map((f) => f.id))).toBe(true)
  })
  test('referências resolvem', () => {
    for (const p of cad.produtos.values()) {
      for (const c of p.componentes) expect(cad.materiais.has(c.materialId), `${p.nome} -> material ${c.materialId}`).toBe(true)
      for (const a of p.acabamentos) expect(cad.acabamentos.has(a), `${p.nome} -> acabamento ${a}`).toBe(true)
    }
    for (const pf of json.precosFornecedor) {
      expect(cad.materiais.has(pf.materialId)).toBe(true)
      expect(json.fornecedores.some((f) => f.id === pf.fornecedorId)).toBe(true)
    }
  })
  test('nomes de produto únicos e config', () => {
    const nomes = json.produtos.map((p) => p.nome)
    expect(new Set(nomes).size).toBe(nomes.length)
    expect(cad.config).toEqual({ valorMinimo: 5000, passoArredondamento: 100 })
    expect(json.categorias).toHaveLength(14)
  })
})
