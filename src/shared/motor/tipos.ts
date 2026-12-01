export type Centavos = number
// maoDeObraPct (produto, faixa, lote) é o % de LUCRO sobre o material; o nome ficou por causa do banco e dos orçamentos gravados.
export type TipoMaterial = 'bobina' | 'chapa' | 'folha' | 'barra' | 'unidade' | 'area' | 'lote'
export interface Lote { quantidade: number; custo: Centavos; prazoDias: number; maoDeObraPct: number | null }
export interface Material {
  id: number; nome: string; categoria: string; tipo: TipoMaterial
  custoCompra: Centavos; qtdCompra: number   // custo unitário = custoCompra/qtdCompra. bobina: por cm; area: por m²; demais: por unidade
  larguraCm: number | null                   // bobina: largura útil; chapa/folha: largura; barra: comprimento
  alturaCm: number | null                    // chapa/folha
  perdaPct: number; lotes: Lote[]; ativo: boolean; estimado: boolean
  /** Bobina comprada de X em X cm (ex.: 100 = de metro em metro): o comprimento arredonda para cima e a perda não soma. */
  compraCadaCm?: number | null
  /** Fornecedor do preço padrão (só para exibir na lista). */
  fornecedorId?: number | null
}
export type RegraQtd =
  | { tipo: 'fixa'; qtd: number }                              // unidades por peça
  | { tipo: 'area'; faces: number; sobraCm: number }           // m²: (L+2s)(A+2s)·faces
  | { tipo: 'perimetro'; faces: number }                       // cm: 2(L+A)·faces
  | { tipo: 'estrutura'; travessaCadaCm: number }              // cm: 2(L+A) + (ceil(L/t)−1)·A
  | { tipo: 'encaixe'; margemCm: number; espacoCm: number; sangriaCm: number } // bobina/chapa/folha
  | { tipo: 'folhas' }                                         // nº de folhas do componente 'encaixe' do produto
  | { tipo: 'lote' }
export interface Componente { materialId: number; regra: RegraQtd; arredondarCm: number | null }
export type CobrancaAcabamento = 'unidade' | 'metro_largura' | 'metro_contorno' | 'fixo' | 'folha'
export interface Acabamento { id: number; nome: string; cobranca: CobrancaAcabamento; custo: Centavos; sugestaoCadaCm: number | null; ativo: boolean; estimado: boolean }
export interface Faixa { ateQtd: number | null; maoDeObraPct: number }        // ordenadas; null = sem limite
export interface Produto {
  id: number; nome: string; categoria: string; origem: 'terceirizado' | 'propria'
  pedeMedida: boolean; larguraPadraoCm: number | null; alturaPadraoCm: number | null
  componentes: Componente[]; acabamentos: number[]; maoDeObraPct: number; faixas: Faixa[]
  entradaPct: number; prazoDias: number; temInstalacao: boolean; descricaoModelo: string
  ativo: boolean; favorito: boolean; estimado: boolean
}
export interface Config { valorMinimo: Centavos; passoArredondamento: Centavos }
export interface Cadastro { materiais: Map<number, Material>; acabamentos: Map<number, Acabamento>; produtos: Map<number, Produto>; config: Config }
