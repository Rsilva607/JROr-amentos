import type { Acabamento, Cadastro, Material, Produto } from './motor/tipos'

export interface SeedCategoria { nome: string; icone: string; ordem: number }
export interface SeedFornecedor { id: number; nome: string }
export interface SeedPrecoFornecedor { materialId: number; fornecedorId: number; custoCompra: number; qtdCompra: number; padrao: boolean }
export interface SeedEmpresa {
  nome: string; cnpj: string; whatsapp: string; email: string; endereco: string; pix: string; titularPix: string
}
export interface ConfigOrcamentoSeed {
  proximaOs: number; validadeDias: number; formasPagamento: string[]; modeloPrazo: string; mensagemWhatsapp: string
  diasParado: number; mensagemRetorno: string
}
export interface SeedJson {
  config: { valorMinimo: number; passoArredondamento: number }
  categorias: SeedCategoria[]
  fornecedores: SeedFornecedor[]
  materiais: Material[]
  acabamentos: Acabamento[]
  produtos: Produto[]
  precosFornecedor: SeedPrecoFornecedor[]
  empresa: SeedEmpresa
  condicoes: string[]
  equipe: string[]
  configOrcamento: ConfigOrcamentoSeed
}

const porId = <T extends { id: number }>(lista: T[]): Map<number, T> => new Map(lista.map((x) => [x.id, x]))

/** Monta o cadastro em memória usado pelo motor a partir do seed. */
export function seedParaCadastro(json: SeedJson): Cadastro {
  return {
    materiais: porId(json.materiais), acabamentos: porId(json.acabamentos), produtos: porId(json.produtos),
    config: { ...json.config },
  }
}
