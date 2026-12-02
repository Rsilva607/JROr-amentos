import type { Repositorio } from '../main/db/repositorio'
import type { Periodo } from './relatorios'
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
  'dadosRelatorio', 'dadosCaixa', 'lerLogo', 'salvarLogo', 'lerFicha',
] as const

export type MetodoRepo = (typeof METODOS_REPO)[number]

/** Métodos que só leem: não invalidam o cache do cadastro. Todos os outros são gravações. */
export const METODOS_LEITURA: readonly MetodoRepo[] = [
  'listarMateriais', 'listarAcabamentos', 'listarProdutos', 'listarFornecedores', 'listarCategorias',
  'listarEquipe', 'listarPrecos', 'historicoMaterial', 'usadoEm', 'lerConfig', 'lerEmpresa', 'lerCondicoes',
  'buscarClientes', 'lerConfigOrcamento', 'lerOrcamento', 'listarOrcamentos',
  'listarClientes', 'lerCliente', 'orcamentosDoCliente', 'clienteSemelhante',
  'dadosRelatorio', 'dadosCaixa', 'lerLogo', 'lerFicha',
]

export type EstadoBanco =
  | { aberto: true; caminho: string }
  | { aberto: false; caminho: string; motivo: 'inacessivel' | 'invalido' | 'versaoNova' | 'configuracao'; mensagem: string }

export interface InfoCelular { ligado: boolean; temPin: boolean; enderecos: string[]; erro: string | null }

export interface SistemaApi {
  salvarPdfCliente(orcamentoId: number): Promise<Resposta<string | null>>
  /** Salva e abre o PDF interno (custos e lucro); nome sugerido `OS N - interno.pdf`. null = cancelou. */
  salvarPdfInterno(orcamentoId: number): Promise<Resposta<string | null>>
  /** Salva e abre o PDF de controle do mês (`Controle JR AAAA-MM.pdf`). null = cancelou. */
  salvarPdfMes(p: Periodo): Promise<Resposta<string | null>>
  /** Salva e abre o PDF dos quadros do relatório (`Relatório JR ….pdf`). null = cancelou. */
  salvarPdfRelatorio(p: Periodo): Promise<Resposta<string | null>>
  /** Salva e abre o CSV do relatório (abre direto no Excel em pt-BR). null = cancelou. */
  salvarCsv(p: Periodo): Promise<Resposta<string | null>>
  abrirWhatsapp(url: string): Promise<Resposta<void>>
  escolherAnexo(): Promise<Resposta<string | null>>
  abrirArquivo(caminho: string): Promise<Resposta<void>>
  /** Anexo (`anexos/...`) como data URL se for imagem; null se não for imagem ou sumiu. */
  lerAnexoImagem(caminho: string): Promise<Resposta<string | null>>
  /** Abre a ficha de camisetas do orçamento no navegador padrão (sobe o servidor local na primeira vez). */
  abrirFicha(orcamentoId: number): Promise<Resposta<void>>
  pdfPronto(): void
  /** Avisa o main se há alterações não salvas (ele pergunta antes de fechar a janela). */
  definirAlteracoes(sujo: boolean): void
  /** Tema da barra de título da janela (o resto da tela é pintado pelo renderer). */
  definirTema(tema: 'claro' | 'escuro' | 'sistema'): void
  estadoBanco(): Promise<Resposta<EstadoBanco>>
  /** Reabre o programa. */
  tentarDeNovo(): Promise<Resposta<void>>
  /** O arquivo do banco responde agora (sem reabrir o programa)? */
  bancoAlcancavel(): Promise<Resposta<boolean>>
  /** Diálogo de arquivo; valida, grava neste computador e reabre. null = cancelou. */
  escolherBanco(): Promise<Resposta<string | null>>
  /** Escolhe a pasta, cria o banco novo a partir do atual (sem orçamentos/clientes, OS 1), grava e reabre. */
  criarBanco(): Promise<Resposta<string | null>>
  infoBanco(): Promise<Resposta<{ caminho: string; pastaBackup: string; backupAutomatico: boolean; revisarBackup?: boolean; ultimoBackup: string | null }>>
  definirBackup(c: { pastaBackup?: string; backupAutomatico?: boolean }): Promise<Resposta<void>>
  escolherPastaBackup(): Promise<Resposta<string | null>>
  fazerBackupAgora(): Promise<Resposta<string>>
  abrirPastaBackup(): Promise<Resposta<void>>
  /** Diálogo, confirmação nativa, restaura e reabre. false = cancelou. */
  restaurarBackup(): Promise<Resposta<boolean>>
  /** Acesso pelo celular neste computador: ligado, se já tem PIN, endereços para digitar no celular e erro ao ligar. */
  infoCelular(): Promise<Resposta<InfoCelular>>
  /** Liga/desliga e troca o PIN (trocar o PIN pede o novo em todos os celulares). */
  definirCelular(c: { ligado?: boolean; pin?: string }): Promise<Resposta<InfoCelular>>
  /** true quando a tela está aberta no navegador do celular (sem as funções do computador). */
  celular?: true
  /** Avisos do main (ex.: backup automático falhou). Devolve a função que cancela a assinatura. */
  aoAvisoSistema(cb: (texto: string) => void): () => void
}

export type Api = {
  [K in MetodoRepo]: (...a: Parameters<Repositorio[K]>) => Promise<Resposta<ReturnType<Repositorio[K]>>>
} & {
  calcularItem(e: ItemEntrada): Promise<Resposta<ItemCalculado>>
}
