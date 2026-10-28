import { describe, it, expect } from 'vitest'
import { custoComponentes } from '@shared/motor/componentes'
import type { Cadastro, Componente, Material, Produto, TipoMaterial } from '@shared/motor/tipos'

function mat(id: number, nome: string, tipo: TipoMaterial, custoCompra: number, qtdCompra: number, extra: Partial<Material> = {}): Material {
  return { id, nome, categoria: 'x', tipo, custoCompra, qtdCompra, larguraCm: null, alturaCm: null, perdaPct: 0, lotes: [], ativo: true, estimado: false, ...extra }
}
function prod(id: number, nome: string, componentes: Componente[]): Produto {
  return {
    id, nome, categoria: 'x', origem: 'propria', pedeMedida: true, larguraPadraoCm: null, alturaPadraoCm: null,
    componentes, acabamentos: [], maoDeObraPct: 0, faixas: [], entradaPct: 0, prazoDias: 1, temInstalacao: false,
    descricaoModelo: '', ativo: true, favorito: false, estimado: false,
  }
}
function cadastro(materiais: Material[]): Cadastro {
  return {
    materiais: new Map(materiais.map((m) => [m.id, m])), acabamentos: new Map(), produtos: new Map(),
    config: { valorMinimo: 0, passoArredondamento: 0 },
  }
}
const lona = mat(1, 'Lona brilho', 'area', 3100, 1)
const ferro = mat(2, 'Ferro', 'barra', 3500, 1, { larguraCm: 600 })
const fixacao = mat(3, 'Fixação', 'unidade', 50, 1)
const parafusos = mat(4, 'Parafusos', 'unidade', 200, 1)
const pvc = mat(5, 'PVC', 'chapa', 6990, 1, { larguraCm: 200, alturaCm: 100 })
const adesivo = mat(6, 'Adesivo brilho', 'area', 2600, 1)
const papel = mat(7, 'Papel 230g', 'folha', 785, 9, { larguraCm: 21, alturaCm: 29.7 })
const tinta = mat(8, 'Tinta', 'unidade', 50, 1)
const deprec = mat(9, 'Depreciação', 'unidade', 20, 1)
const vinil = mat(10, 'Vinil azul', 'bobina', 2600, 100, { larguraCm: 120, perdaPct: 10 })
const cad = cadastro([lona, ferro, fixacao, parafusos, pvc, adesivo, papel, tinta, deprec, vinil])

const painel = prod(1, 'Painel', [
  { materialId: 1, regra: { tipo: 'area', faces: 1, sobraCm: 10 }, arredondarCm: null },
  { materialId: 2, regra: { tipo: 'estrutura', travessaCadaCm: 100 }, arredondarCm: 100 },
  { materialId: 3, regra: { tipo: 'estrutura', travessaCadaCm: 100 }, arredondarCm: 100 },
])
const cavalete = prod(2, 'Cavalete', [
  { materialId: 1, regra: { tipo: 'area', faces: 2, sobraCm: 0 }, arredondarCm: null },
  { materialId: 2, regra: { tipo: 'perimetro', faces: 2 }, arredondarCm: 100 },
  { materialId: 4, regra: { tipo: 'fixa', qtd: 1 }, arredondarCm: null },
])
const placa = prod(3, 'Placa', [
  { materialId: 5, regra: { tipo: 'encaixe', margemCm: 0, espacoCm: 0, sangriaCm: 0 }, arredondarCm: null },
  { materialId: 6, regra: { tipo: 'area', faces: 1, sobraCm: 0 }, arredondarCm: null },
])
const cartao = prod(4, 'Cartão Canon', [
  { materialId: 8, regra: { tipo: 'folhas' }, arredondarCm: null },
  { materialId: 9, regra: { tipo: 'folhas' }, arredondarCm: null },
  { materialId: 7, regra: { tipo: 'encaixe', margemCm: 0, espacoCm: 0, sangriaCm: 0 }, arredondarCm: null },
])
const recorte = prod(5, 'Vinil recorte', [
  { materialId: 10, regra: { tipo: 'encaixe', margemCm: 0, espacoCm: 0, sangriaCm: 0 }, arredondarCm: null },
])

describe('custoComponentes', () => {
  it('painel 300x100', () => {
    const r = custoComponentes(painel, { l: 300, a: 100 }, 1, null, cad, false)
    expect(r.material).toBeCloseTo(18237.33, 1)
    expect(r.linhas).toHaveLength(3)
    expect(r.linhas[0].unidade).toBe('m²')
    expect(r.linhas[1].unidade).toBe('m')
    expect(r.linhas[1].quantidade).toBeCloseTo(10)
  })
  it('cavalete 70x100', () => {
    const r = custoComponentes(cavalete, { l: 70, a: 100 }, 1, null, cad, false)
    expect(r.material).toBeCloseTo(8623.33, 1)
  })
  it('placa 60x40 e chapa inteira', () => {
    const r = custoComponentes(placa, { l: 60, a: 40 }, 1, null, cad, false)
    expect(r.material).toBeCloseTo(1789, 0)
    expect(r.encaixe?.tipo).toBe('chapa')
    const i = custoComponentes(placa, { l: 60, a: 40 }, 1, null, cad, true)
    expect(i.material).toBeCloseTo(6990 + 624, 0)
  })
  it('cartão Canon 100 un', () => {
    const r = custoComponentes(cartao, { l: 9, a: 5 }, 100, null, cad, false)
    expect(r.material).toBeCloseTo(1415, 0)
    expect(r.encaixe?.tipo).toBe('folha')
  })
  it('vinil recorte com perda', () => {
    const r = custoComponentes(recorte, { l: 50, a: 30 }, 1, null, cad, false)
    expect(r.material).toBeCloseTo(858, 0)
    expect(r.linhas[0].unidade).toBe('cm')
  })
  it('barra inteira: 7 m de ferro (1 e 1/6 barra) vira 2 barras', () => {
    const r = custoComponentes(cavalete, { l: 70, a: 100 }, 1, null, cad, false, true)
    expect(r.linhas[1]).toMatchObject({ quantidade: 2, unidade: 'barra', custo: 7000 })
    expect(r.material).toBeCloseTo(8623.33 - 3500 * 7 / 6 + 7000, 1)
    const exata = custoComponentes(prod(6, 'x', [{ materialId: 2, regra: { tipo: 'perimetro', faces: 1 }, arredondarCm: null }]), { l: 200, a: 100 }, 2, null, cad, false, true)
    expect(exata.linhas[0]).toMatchObject({ quantidade: 2, custo: 7000 }) // 12 m = 2 barras certinhas
  })
  it('vinil comprado de metro em metro: arredonda para cima e não soma a perda', () => {
    const c = cadastro([{ ...vinil, compraCadaCm: 100 }])
    const um = custoComponentes(recorte, { l: 50, a: 30 }, 1, null, c, false)
    expect(um.linhas[0]).toMatchObject({ quantidade: 100, unidade: 'cm', custo: 2600 })
    const metroEMeio = custoComponentes(recorte, { l: 100, a: 150 }, 1, null, c, false) // 100 de largura cabe na bobina: 150 cm
    expect(metroEMeio.linhas[0]).toMatchObject({ quantidade: 200, custo: 5200 })
    const certinho = custoComponentes(recorte, { l: 100, a: 200 }, 1, null, c, false)
    expect(certinho.linhas[0]).toMatchObject({ quantidade: 200, custo: 5200 })
  })
  it('vinil comprado por metro também arredonda na regra de perímetro', () => {
    const c = cadastro([{ ...vinil, compraCadaCm: 100 }])
    const p = prod(7, 'Contorno', [{ materialId: 10, regra: { tipo: 'perimetro', faces: 1 }, arredondarCm: null }])
    const r = custoComponentes(p, { l: 30, a: 20 }, 1, null, c, false) // 100 cm certinho
    expect(r.linhas[0]).toMatchObject({ quantidade: 100, custo: 2600 })
    const r2 = custoComponentes(p, { l: 40, a: 20 }, 1, null, c, false) // 120 cm → 200 cm
    expect(r2.linhas[0]).toMatchObject({ quantidade: 200, custo: 5200 })
  })
  it('material inativo avisa e calcula', () => {
    const c = cadastro([{ ...lona, ativo: false }, ferro, fixacao])
    const r = custoComponentes(painel, { l: 300, a: 100 }, 1, null, c, false)
    expect(r.avisos).toContain('Material inativo: Lona brilho')
    expect(r.material).toBeCloseTo(18237.33, 1)
  })
  it('material inexistente', () => {
    const r = custoComponentes(painel, { l: 300, a: 100 }, 1, null, cadastro([]), false)
    expect(r.avisos).toContain('Material 1 não encontrado')
    expect(r.material).toBe(0)
  })
  it('lote: custo uma vez; lote ausente avisa', () => {
    const cartaoMat = mat(20, 'Cartão', 'lote', 0, 1, { lotes: [{ quantidade: 1000, custo: 9000, prazoDias: 3, maoDeObraPct: null }] })
    const p = prod(9, 'Cartão lote', [{ materialId: 20, regra: { tipo: 'lote' }, arredondarCm: null }])
    const c = cadastro([cartaoMat])
    const ok = custoComponentes(p, null, 1000, 1000, c, false)
    expect(ok.material).toBe(9000)
    expect(ok.linhas[0].unidade).toBe('lote')
    const falta = custoComponentes(p, null, 500, 500, c, false)
    expect(falta.material).toBe(0)
    expect(falta.avisos).toContain('Lote de 500 não cadastrado em Cartão')
  })
  it('medida nula avisa sem NaN', () => {
    const r = custoComponentes(cavalete, null, 1, null, cad, false)
    expect(r.avisos).toContain('Informe largura e altura')
    expect(Number.isNaN(r.material)).toBe(false)
    expect(r.material).toBe(200) // só parafusos (fixa)
  })
  it("'folhas' sem encaixe em folha", () => {
    const p = prod(8, 'x', [{ materialId: 8, regra: { tipo: 'folhas' }, arredondarCm: null }])
    const r = custoComponentes(p, { l: 9, a: 5 }, 100, null, cad, false)
    expect(r.avisos).toContain("Regra 'folhas' sem encaixe em folha")
    expect(r.material).toBe(0)
  })
})
