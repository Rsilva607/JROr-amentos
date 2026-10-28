import type { Repositorio } from '../main/db/repositorio'
import type { ItemCalculado, ItemEntrada } from './motor/item'

export type Resposta<T> = { ok: true; valor: T } | { ok: false; erro: string }

/** Métodos do Repositorio expostos ao renderer (única fonte, usada por main e preload). */
export const METODOS_REPO = [
  'listarMateriais', 'listarAcabamentos', 'listarProdutos', 'listarFornecedores', 'listarCategorias',
  'listarEquipe', 'listarPrecos',
  'salvarMaterial', 'desativarMaterial', 'historicoMaterial', 'usadoEm', 'excluirMaterial',
  'salvarPreco', 'definirPadrao', 'reajustarCategoria',
  'salvarAcabamento', 'desativarAcabamento',
  'salvarProduto', 'desativarProduto', 'alternarFavorito', 'duplicarProduto',
  'salvarFornecedor', 'desativarFornecedor', 'salvarCategoria', 'desativarCategoria', 'salvarEquipe',
  'lerConfig', 'salvarConfig', 'lerEmpresa', 'salvarEmpresa', 'lerCondicoes', 'salvarCondicoes',
  'buscarClientes', 'salvarCliente', 'lerConfigOrcamento', 'salvarConfigOrcamento',
  'salvarOrcamento', 'lerOrcamento', 'listarOrcamentos', 'duplicarOrcamento',
  'mudarStatus', 'registrarEnvio', 'listarClientes', 'lerCliente', 'orcamentosDoCliente', 'clienteSemelhante',
  'dadosRelatorio', 'lerLogo', 'salvarLogo',
] as const

export type MetodoRepo = (typeof METODOS_REPO)[number]

/** Métodos que só leem: não invalidam o cache do cadastro. Todos os outros são gravações. */
export const METODOS_LEITURA: readonly MetodoRepo[] = [
  'listarMateriais', 'listarAcabamentos', 'listarProdutos', 'listarFornecedores', 'listarCategorias',
  'listarEquipe', 'listarPrecos', 'historicoMaterial', 'usadoEm', 'lerConfig', 'lerEmpresa', 'lerCondicoes',
  'buscarClientes', 'lerConfigOrcamento', 'lerOrcamento', 'listarOrcamentos',
  'listarClientes', 'lerCliente', 'orcamentosDoCliente', 'clienteSemelhante',
  'dadosRelatorio', 'lerLogo',
]

export interface SistemaApi {
  salvarPdfCliente(orcamentoId: number): Promise<Resposta<string | null>>
  abrirWhatsapp(url: string): Promise<Resposta<void>>
  escolherAnexo(): Promise<Resposta<string | null>>
  abrirArquivo(caminho: string): Promise<Resposta<void>>
  pdfPronto(): void
  /** Avisa o main se há alterações não salvas (ele pergunta antes de fechar a janela). */
  definirAlteracoes(sujo: boolean): void
}

export type Api = {
  [K in MetodoRepo]: (...a: Parameters<Repositorio[K]>) => Promise<Resposta<ReturnType<Repositorio[K]>>>
} & {
  calcularItem(e: ItemEntrada): Promise<Resposta<ItemCalculado>>
}
