/** Ficha de pedido de camisetas: preenchida no navegador, gravada na tabela `ficha` (uma por orçamento, com um ou mais modelos). */

/** `conferir`: a leitura do WhatsApp foi um palpite; a linha fica amarela na tela até ser mexida. */
export interface LinhaFicha { nome: string; modelo: string; tam: string; manga: 'Curta' | 'Longa' | ''; qtd: number | null; obs: string; conferir?: true }

/** Um modelo de camiseta do pedido: opções, layout e lista de nomes próprios. Cada um sai numa folha. */
export interface ModeloFicha {
  entrega: string
  gola: string; acabamento: string; corGola: string; punho: string; bolso: string
  tecido: string; tecidoOutro: string; arte: string; local: string; obs: string
  /** 4 caminhos `anexos/...`: manga curta frente, manga curta costas, manga longa frente, manga longa costas. */
  layout: (string | null)[]
  linhas: LinhaFicha[]
}

export interface FichaCamisetas { modelos: ModeloFicha[] }

export const LIMITE_LINHAS = 500
export const LIMITE_TEXTO = 200

const CAMPOS_TEXTO = ['entrega', 'gola', 'acabamento', 'corGola', 'punho', 'bolso', 'tecido', 'tecidoOutro', 'arte', 'local', 'obs'] as const
const MANGAS = ['Curta', 'Longa', '']

function erro(msg: string): never { throw new Error(`Ficha inválida: ${msg}`) }

function textoValido(v: unknown, campo: string): string {
  if (typeof v !== 'string') erro(`${campo} precisa ser texto`)
  if (v.length > LIMITE_TEXTO) erro(`${campo} passa de ${LIMITE_TEXTO} caracteres`)
  return v
}

/** Confere o JSON que chega do navegador e devolve só os campos conhecidos. Lança se algo estiver fora do formato. */
export function validarFicha(x: unknown): FichaCamisetas {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) erro('formato')
  const modelos = (x as Record<string, unknown>).modelos
  if (!Array.isArray(modelos) || modelos.length === 0) erro('precisa ter pelo menos um modelo')
  return { modelos: modelos.map((m, i) => validarModelo(m, modelos.length > 1 ? `modelo ${i + 1}: ` : '')) }
}

function validarModelo(x: unknown, onde: string): ModeloFicha {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) erro(`${onde}formato`)
  const o = x as Record<string, unknown>
  const f = {} as ModeloFicha
  const falha: (msg: string) => never = (msg) => erro(onde + msg)
  const texto = (v: unknown, campo: string): string => textoValido(v, onde + campo)
  for (const c of CAMPOS_TEXTO) f[c] = texto(o[c], c)

  if (!Array.isArray(o.layout) || o.layout.length !== 4) falha('layout precisa ter 4 quadros')
  f.layout = o.layout.map((c, i) => {
    if (c === null) return null
    const s = texto(c, `layout ${i + 1}`)
    if (!s.startsWith('anexos/')) falha(`layout ${i + 1} fora da pasta de anexos`)
    return s
  })

  if (!Array.isArray(o.linhas)) falha('linhas precisa ser uma lista')
  if (o.linhas.length > LIMITE_LINHAS) falha(`mais de ${LIMITE_LINHAS} linhas`)
  f.linhas = o.linhas.map((l, i) => {
    if (typeof l !== 'object' || l === null || Array.isArray(l)) falha(`linha ${i + 1}`)
    const r = l as Record<string, unknown>
    const manga = r.manga
    if (typeof manga !== 'string' || !MANGAS.includes(manga)) falha(`manga da linha ${i + 1}`)
    const qtd = r.qtd
    if (qtd !== null && (typeof qtd !== 'number' || !Number.isInteger(qtd) || qtd < 0 || qtd > 99999)) falha(`quantidade da linha ${i + 1}`)
    if (r.conferir !== undefined && typeof r.conferir !== 'boolean') falha(`marca de conferir da linha ${i + 1}`)
    return {
      nome: texto(r.nome, `nome da linha ${i + 1}`), modelo: texto(r.modelo, `modelo da linha ${i + 1}`),
      tam: texto(r.tam, `tamanho da linha ${i + 1}`), manga: manga as LinhaFicha['manga'], qtd: qtd as number | null,
      obs: texto(r.obs, `obs. da linha ${i + 1}`), ...(r.conferir === true ? { conferir: true as const } : {}),
    }
  })
  return f
}

/** Total de peças de todos os modelos, com a mesma conta da página: linha com nome, tamanho ou manga e sem quantidade vale 1. */
export function totalPecas(f: FichaCamisetas): number {
  return f.modelos.reduce((s, m) => s + m.linhas.reduce((t, l) => t + (l.qtd || (l.nome.trim() || l.tam.trim() || l.manga ? 1 : 0)), 0), 0)
}

/** O botão da ficha só aparece em orçamentos com camiseta (pelo nome do produto ou pela descrição do item). */
export function temCamiseta(itens: { produtoNome: string | null; descricao: string }[]): boolean {
  return itens.some((i) => /camiset/i.test(`${i.produtoNome ?? ''} ${i.descricao}`))
}
