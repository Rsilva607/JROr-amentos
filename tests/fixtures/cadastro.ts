import type { Acabamento, Cadastro, Componente, Faixa, Material, Produto, TipoMaterial } from '@shared/motor/tipos'

export function mat(id: number, nome: string, tipo: TipoMaterial, custoCompra: number, qtdCompra: number, extra: Partial<Material> = {}): Material {
  return { id, nome, categoria: 'x', tipo, custoCompra, qtdCompra, larguraCm: null, alturaCm: null, perdaPct: 0, lotes: [], ativo: true, estimado: false, ...extra }
}
export function prod(id: number, nome: string, componentes: Componente[], extra: Partial<Produto> = {}): Produto {
  return {
    id, nome, categoria: 'x', origem: 'propria', pedeMedida: true, larguraPadraoCm: null, alturaPadraoCm: null,
    componentes, acabamentos: [], maoDeObraPct: 0, faixas: [] as Faixa[], entradaPct: 0, prazoDias: 1, temInstalacao: false,
    descricaoModelo: '', ativo: true, favorito: false, estimado: false, ...extra,
  }
}
export function acab(id: number, nome: string, cobranca: Acabamento['cobranca'], custo: number, extra: Partial<Acabamento> = {}): Acabamento {
  return { id, nome, cobranca, custo, sugestaoCadaCm: null, ativo: true, estimado: false, ...extra }
}
export function cadastro(
  materiais: Material[], produtos: Produto[], acabamentos: Acabamento[] = [],
  config = { valorMinimo: 5000, passoArredondamento: 100 },
): Cadastro {
  return {
    materiais: new Map(materiais.map((m) => [m.id, m])), acabamentos: new Map(acabamentos.map((a) => [a.id, a])),
    produtos: new Map(produtos.map((p) => [p.id, p])), config,
  }
}
