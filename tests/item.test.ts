import { describe, it, expect } from 'vitest'
import { calcularItem, pctDaFaixa, sugestaoAcabamento } from '@shared/motor/item'
import type { Acabamento } from '@shared/motor/tipos'
import type { ItemEntrada } from '@shared/motor/item'
import { acab, cadastro, mat, prod } from './fixtures/cadastro'

const enc = { tipo: 'encaixe', margemCm: 0, espacoCm: 0, sangriaCm: 0 } as const
const mats = [
  mat(1, 'Lona brilho', 'area', 3100, 1), mat(2, 'Ferro', 'barra', 3500, 1, { larguraCm: 600 }),
  mat(5, 'PVC', 'chapa', 6990, 1, { larguraCm: 200, alturaCm: 100 }), mat(6, 'Adesivo brilho', 'area', 2600, 1),
  mat(7, 'Papel 230g', 'folha', 785, 9, { larguraCm: 21, alturaCm: 29.7 }),
  mat(8, 'Tinta', 'unidade', 50, 1), mat(9, 'Depreciação', 'unidade', 20, 1),
  mat(11, 'Vinil', 'area', 2600, 1),
  mat(12, 'Cartão lote', 'lote', 0, 1, { lotes: [{ quantidade: 50, custo: 2000, prazoDias: 3, maoDeObraPct: 100 }, { quantidade: 100, custo: 3000, prazoDias: 3, maoDeObraPct: null }, { quantidade: 1000, custo: 5500, prazoDias: 3, maoDeObraPct: 118.2 }] }),
]
const PLACA = 1, ADESIVO = 2, CARTAO = 3, BANNER = 4, LOTEP = 5, INATIVO = 6
const placa = prod(PLACA, 'Placa PVC', [
  { materialId: 5, regra: enc, arredondarCm: null }, { materialId: 6, regra: { tipo: 'area', faces: 1, sobraCm: 0 }, arredondarCm: null },
], { maoDeObraPct: 235, descricaoModelo: '{produto} {medida}' })
const adesivo = prod(ADESIVO, 'Adesivo', [{ materialId: 11, regra: { tipo: 'area', faces: 1, sobraCm: 0 }, arredondarCm: null }], { maoDeObraPct: 200, temInstalacao: true })
const cartao = prod(CARTAO, 'Cartão Canon', [
  { materialId: 8, regra: { tipo: 'folhas' }, arredondarCm: null }, { materialId: 9, regra: { tipo: 'folhas' }, arredondarCm: null },
  { materialId: 7, regra: enc, arredondarCm: null },
], { maoDeObraPct: 355, faixas: [{ ateQtd: 100, maoDeObraPct: 465 }, { ateQtd: 250, maoDeObraPct: 420 }, { ateQtd: null, maoDeObraPct: 355 }] })
const banner = prod(BANNER, 'Banner', [{ materialId: 1, regra: { tipo: 'area', faces: 1, sobraCm: 0 }, arredondarCm: null }], { maoDeObraPct: 285 })
const lotep = prod(LOTEP, 'Cartão lote', [{ materialId: 12, regra: { tipo: 'lote' }, arredondarCm: null }], { maoDeObraPct: 300, pedeMedida: false })
const inativo = prod(INATIVO, 'Inativo', [{ materialId: 13, regra: { tipo: 'fixa', qtd: 1 }, arredondarCm: null }], { pedeMedida: false })
const acabs = [
  acab(1, 'Bastão', 'metro_largura', 900), acab(2, 'Cordão', 'fixo', 300),
  acab(3, 'Ilhós', 'unidade', 100, { sugestaoCadaCm: 50 }), acab(4, 'Refile', 'metro_contorno', 100),
  acab(5, 'Verniz', 'folha', 10), acab(6, 'Velho', 'fixo', 100, { ativo: false }),
]
const cad = cadastro([...mats, mat(13, 'Velho mat', 'unidade', 100, 1, { ativo: false })], [placa, adesivo, cartao, banner, lotep, inativo], acabs)

const base: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
const cart: ItemEntrada = { ...base, produtoId: CARTAO, larguraCm: 9, alturaCm: 5 }
const pl: ItemEntrada = { ...base, produtoId: PLACA, quantidade: 1, larguraCm: 60, alturaCm: 40 }

describe('receita que exige medida com pedeMedida desligado', () => {
  it('sem medida o item fica inválido (sem total parcial)', () => {
    const semFlag = prod(20, 'Sem flag', [{ materialId: 1, regra: { tipo: 'area', faces: 1, sobraCm: 0 }, arredondarCm: null }], { pedeMedida: false, maoDeObraPct: 100 })
    const c2 = cadastro(mats, [semFlag])
    const r = calcularItem({ ...base, produtoId: 20, quantidade: 1 }, c2)
    expect(r.total).toBeNull()
    expect(r.unitario).toBeNull()
    expect(r.precoCalculado).toBeNull()
    expect(r.avisos).toContain('Informe largura e altura')
  })
})

describe('calcularItem', () => {
  it('placa 60x40', () => {
    const r = calcularItem(pl, cad)
    expect(r.total).toBe(6000)
    expect(r.descricao).toBe('Placa PVC 60x40cm')
    expect(r.unitario).toBe(6000)
    expect(r.maoDeObra).toBe(6000 - r.material)
  })
  it('medida faltando / zero', () => {
    expect(calcularItem({ ...pl, larguraCm: null }, cad).total).toBeNull()
    const z = calcularItem({ ...pl, larguraCm: 0 }, cad)
    expect(z.total).toBeNull(); expect(z.precoCalculado).toBeNull(); expect(z.avisos.length).toBeGreaterThan(0)
  })
  it('quantidade 0', () => {
    const r = calcularItem({ ...pl, quantidade: 0 }, cad)
    expect(r.avisos.length).toBeGreaterThan(0); expect(r.total).toBeNull()
  })
  it('precoAlvo', () => {
    const r = calcularItem({ ...pl, precoAlvo: 6000 }, cad)
    expect(r.maoDeObraPct).toBeCloseTo(235.4, 1); expect(r.total).toBe(6000)
  })
  it('precoManual', () => {
    const r = calcularItem({ ...pl, precoManual: 7000 }, cad)
    expect(r.total).toBe(7000); expect(r.ajustadoManualmente).toBe(true); expect(r.precoCalculado).toBe(6000)
    expect(r.maoDeObra).toBe(7000 - 1789); expect(r.maoDeObraPct).toBeCloseTo(291.3, 1)
  })
  it('instalação soma ao total', () => {
    const a: ItemEntrada = { ...base, produtoId: ADESIVO, quantidade: 1, larguraCm: 50, alturaCm: 30 }
    const semInst = calcularItem(a, cad)
    expect(calcularItem({ ...a, instalacao: 3000 }, cad).total).toBe(semInst.total! + 3000)
  })
  it('mão de obra em R$ soma ao total como fixo e o lucro (maoDeObra) não muda', () => {
    const r = calcularItem({ ...pl, maoDeObraValor: 2500 }, cad)
    // 1789 × 3,35 = 5993 + 2500 = 8493 → 8500
    expect(r.total).toBe(8500); expect(r.maoDeObraValor).toBe(2500); expect(r.maoDeObraPct).toBe(235)
    expect(r.maoDeObra).toBe(8500 - 2500 - r.material)
  })
  it('item antigo sem maoDeObraValor = 0', () => {
    const r = calcularItem(pl, cad)
    expect(r.maoDeObraValor).toBe(0); expect(r.total).toBe(6000)
  })
  it('preço alvo com mão de obra em R$: o % desconta a mão de obra (fixo)', () => {
    const r = calcularItem({ ...pl, maoDeObraValor: 2500, instalacao: 1000, precoAlvo: 9500 }, cad)
    expect(r.total).toBe(9500)
    expect(r.maoDeObraPct).toBeCloseTo(Math.round(((9500 - 3500) / 1789 - 1) * 1000) / 10, 5)
    expect(r.maoDeObra).toBe(9500 - 3500 - 1789)
    // o mesmo % volta ao mesmo preço
    expect(calcularItem({ ...pl, maoDeObraValor: 2500, instalacao: 1000, maoDeObraPct: r.maoDeObraPct }, cad).total).toBe(9500)
  })
  it('faixas e sugestão', () => {
    expect(calcularItem({ ...cart, quantidade: 100 }, cad).total).toBe(8000)
    expect(calcularItem({ ...cart, quantidade: 101 }, cad).total!).toBe(8000)
    expect(calcularItem({ ...cart, quantidade: 100 }, cad).sugestaoQtd).toBe(108)
  })
  it('item livre', () => {
    const r = calcularItem({ ...base, produtoId: null, quantidade: 1, precoManual: 2000, descricaoLivre: 'Arte' }, cad)
    expect(r.total).toBe(2000); expect(r.descricao).toBe('Arte'); expect(r.material).toBe(0); expect(r.maoDeObra).toBe(2000)
    const s = calcularItem({ ...base, produtoId: null }, cad)
    expect(s.total).toBeNull(); expect(s.avisos).toContain('Informe o valor')
  })
  it('banner com bastão e cordão', () => {
    const r = calcularItem({ ...base, produtoId: BANNER, larguraCm: 100, alturaCm: 100,
      acabamentos: [{ acabamentoId: 1, quantidade: null }, { acabamentoId: 2, quantidade: null }] }, cad)
    expect(r.total).toBe(20000)
    expect(r.linhas.map((l) => l.unidade)).toEqual(['m²', 'm', 'un'])
    expect(r.descricao).toBe('Banner 100x100cm Bastão, Cordão')
  })
  it('acabamentos unidade (sugestão), contorno, inativo e inexistente', () => {
    const r = calcularItem({ ...pl, acabamentos: [{ acabamentoId: 3, quantidade: null }, { acabamentoId: 4, quantidade: null }, { acabamentoId: 6, quantidade: null }, { acabamentoId: 99, quantidade: null }] }, cad)
    expect(r.linhas.find((l) => l.rotulo === 'Ilhós')!.quantidade).toBe(4)
    expect(r.linhas.find((l) => l.rotulo === 'Refile')!.quantidade).toBeCloseTo(2)
    expect(r.avisos.some((a) => a.includes('inativo'))).toBe(true)
    expect(r.avisos.some((a) => a.includes('não encontrado'))).toBe(true)
  })
  it('acabamento por folha', () => {
    const r = calcularItem({ ...cart, quantidade: 100, acabamentos: [{ acabamentoId: 5, quantidade: null }] }, cad)
    expect(r.linhas.at(-1)!.unidade).toBe('folha'); expect(r.linhas.at(-1)!.quantidade).toBe(9)
  })
  it('material inativo avisa e continua', () => {
    const r = calcularItem({ ...base, produtoId: INATIVO }, cad)
    expect(r.avisos.some((a) => a.includes('Material inativo'))).toBe(true); expect(r.total).not.toBeNull()
  })
  it('pct do lote e override', () => {
    const r = calcularItem({ ...base, produtoId: LOTEP, quantidade: 50, loteQtd: 50 }, cad)
    expect(r.maoDeObraPct).toBe(100); expect(r.total).toBe(4000)
    expect(calcularItem({ ...base, produtoId: LOTEP, quantidade: 100, loteQtd: 100 }, cad).maoDeObraPct).toBe(300)
    expect(calcularItem({ ...base, produtoId: LOTEP, quantidade: 50, loteQtd: 50, maoDeObraPct: 0 }, cad).total).toBe(2000)
  })
  it('lote define a quantidade', () => {
    const r = calcularItem({ ...base, produtoId: LOTEP, quantidade: null, loteQtd: 1000 }, cad)
    expect(r.total).toBe(12000); expect(r.unitario).toBe(12)
    const s = calcularItem({ ...base, produtoId: LOTEP, quantidade: 5, loteQtd: null }, cad)
    expect(s.total).toBeNull(); expect(s.avisos).toContain('Escolha o lote')
  })
  it('descrição com modelo vazio e produto inexistente', () => {
    expect(calcularItem({ ...base, produtoId: ADESIVO, larguraCm: 1.5, alturaCm: 2 }, cad).descricao).toBe('Adesivo 1,5x2cm')
    expect(calcularItem({ ...base, produtoId: 999 }, cad).total).toBeNull()
  })
  it('pctDaFaixa', () => {
    expect(pctDaFaixa(cartao, 100, null, null)).toBe(465)
    expect(pctDaFaixa(cartao, 101, null, null)).toBe(420)
    expect(pctDaFaixa(cartao, 5000, null, null)).toBe(355)
    expect(pctDaFaixa(placa, 1, null, null)).toBe(235)
  })
})

describe('sugestaoAcabamento (fonte única do motor e do formulário)', () => {
  const ac = (cobranca: Acabamento['cobranca'], sug: number | null): Acabamento =>
    ({ id: 1, nome: 'x', cobranca, custo: 100, sugestaoCadaCm: sug, ativo: true, estimado: false })
  it('unidade: Ilhós a cada 50 cm em 100×100 = 8; sem medida ou sem sugestão = 1', () => {
    expect(sugestaoAcabamento(ac('unidade', 50), { l: 100, a: 100 })).toBe(8)
    expect(sugestaoAcabamento(ac('unidade', 50), null)).toBe(1)
    expect(sugestaoAcabamento(ac('unidade', null), { l: 100, a: 100 })).toBe(1)
  })
  it('metro_largura = 2 lados; contorno, fixo e folha = null', () => {
    expect(sugestaoAcabamento(ac('metro_largura', null), { l: 100, a: 100 })).toBe(2)
    expect(sugestaoAcabamento(ac('fixo', null), { l: 100, a: 100 })).toBeNull()
    expect(sugestaoAcabamento(ac('metro_contorno', null), null)).toBeNull()
    expect(sugestaoAcabamento(ac('folha', null), null)).toBeNull()
  })
})

describe('material terceirizado', () => {
  const t = { fornecedorId: 7, fornecedorNome: 'Gráfica Sul', custo: 1000 }
  it('produto: o custo entra como material, numa linha própria, e o lucro % incide por cima', () => {
    const r = calcularItem({ ...pl, terceirizado: t }, cad)
    // (1789 + 1000) × 3,35 = 9343 → 9300
    expect(r.material).toBe(2789); expect(r.total).toBe(9300); expect(r.maoDeObra).toBe(9300 - 2789)
    expect(r.linhas.at(-1)).toEqual({ rotulo: 'Terceirizado · Gráfica Sul', materialId: null, quantidade: 1, unidade: 'un', custo: 1000, terceirizado: true })
    expect(r.terceirizado).toEqual(t)
    expect(calcularItem(pl, cad).terceirizado).toBeUndefined()
    expect(calcularItem({ ...pl, terceirizado: null }, cad).total).toBe(6000)
  })
  it('produto com preço alvo: o % recalculado considera o terceirizado', () => {
    const r = calcularItem({ ...pl, terceirizado: t, precoAlvo: 12000 }, cad)
    expect(r.total).toBe(12000); expect(r.maoDeObraPct).toBeCloseTo(330.3, 5); expect(r.maoDeObra).toBe(12000 - 2789)
  })
  it('avulso "Valor total": o custo vira material e o lucro é o resto', () => {
    const r = calcularItem({ ...base, descricaoLivre: 'Fachada', precoManual: 10000, terceirizado: { ...t, custo: 4000 } }, cad)
    expect(r.total).toBe(10000); expect(r.material).toBe(4000); expect(r.maoDeObra).toBe(6000)
    expect(r.maoDeObraPct).toBe(150); expect(r.ajustadoManualmente).toBe(true)
    expect(r.linhas).toHaveLength(1); expect(r.terceirizado?.custo).toBe(4000)
  })
  it('avulso "Lucro %" (precoManual null + terceirizado): total = custo × (1 + %), arredondado; padrão 100%', () => {
    const e: ItemEntrada = { ...base, descricaoLivre: 'Fachada', quantidade: 2, terceirizado: { ...t, custo: 4567 } }
    const r = calcularItem(e, cad)
    expect(r.total).toBe(9100); expect(r.precoCalculado).toBe(9100); expect(r.unitario).toBe(4550)
    expect(r.material).toBe(4567); expect(r.maoDeObra).toBe(9100 - 4567); expect(r.maoDeObraPct).toBe(100)
    expect(r.ajustadoManualmente).toBe(false)
    expect(calcularItem({ ...e, maoDeObraPct: 50 }, cad).total).toBe(6900)
    const zero = calcularItem({ ...e, terceirizado: { ...t, custo: 0 } }, cad)
    expect(zero.total).toBeNull(); expect(zero.avisos).toContain('Informe quanto o fornecedor cobrou')
  })
})
