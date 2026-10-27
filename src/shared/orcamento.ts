import { formatarReais } from './dinheiro'
import { calcularItem } from './motor/item'
import type { ItemCalculado, ItemEntrada } from './motor/item'
import { calcularTotais } from './motor/orcamento'
import type { OpcoesTotais, Totais } from './motor/orcamento'
import type { Cadastro, Centavos, Config, Produto } from './motor/tipos'

export interface Cliente { id: number | null; nome: string; documento: string; telefone: string; rua: string; numero: string; bairro: string; cidade: string }
export type OrigemItem = 'terceirizado' | 'propria' | 'livre'
export interface ItemOrcamento {
  chave: string
  entrada: ItemEntrada; calculado: ItemCalculado
  produtoNome: string | null; origem: OrigemItem
  descricao: string
  ocultarUnitario: boolean
}
export type StatusOrcamento = 'aguardando' | 'producao' | 'entregue' | 'cancelado'
export interface Orcamento {
  id: number | null; os: number | null; data: string; cliente: Cliente; atendente: string
  status: StatusOrcamento; itens: ItemOrcamento[]
  desconto: OpcoesTotais['desconto']; aplicarMinimo: boolean; entradaPct: number
  prazo: string; validadeDias: number; pagamento: string[]; observacoes: string; anexo: string | null
  versao: number
  /** Valor mínimo do pedido congelado ao salvar; ausente em orçamentos antigos (usa o da config). */
  valorMinimo?: Centavos
}
export interface ConfigOrcamento { proximaOs: number; validadeDias: number; formasPagamento: string[]; modeloPrazo: string; mensagemWhatsapp: string }
export interface ItemListaOrcamento { id: number; os: number; data: string; clienteNome: string; atendente: string; status: StatusOrcamento; total: Centavos }
export interface Resumo extends Totais { lucro: Centavos; itensValidos: number }
export interface Diferenca { chave: string; descricao: string; antes: Centavos | null; depois: Centavos | null }

const ENTRADA_INICIAL = 50

export function orcamentoVazio(cfg: ConfigOrcamento, atendente: string, hoje: string): Orcamento {
  return {
    id: null, os: null, data: hoje,
    cliente: { id: null, nome: '', documento: '', telefone: '', rua: '', numero: '', bairro: '', cidade: '' },
    atendente, status: 'aguardando', itens: [], desconto: null, aplicarMinimo: true, entradaPct: ENTRADA_INICIAL,
    prazo: '', validadeDias: cfg.validadeDias, pagamento: [], observacoes: '', anexo: null, versao: 0,
  }
}

export function itemDoCalculo(entrada: ItemEntrada, calculado: ItemCalculado, produto: Produto | null): ItemOrcamento {
  if (calculado.total === null) throw new Error('Item sem preço válido')
  return {
    chave: crypto.randomUUID(), entrada, calculado,
    produtoNome: produto ? produto.nome : null, origem: produto ? produto.origem : 'livre',
    descricao: calculado.descricao, ocultarUnitario: false,
  }
}

export function resumir(o: Orcamento, config: Config): Resumo {
  const validos = o.itens.filter((i) => i.calculado.total !== null)
  const totais = calcularTotais(
    validos.map((i) => i.calculado.total as Centavos),
    { desconto: o.desconto, aplicarMinimo: o.aplicarMinimo, entradaPct: o.entradaPct },
    { ...config, valorMinimo: o.valorMinimo ?? config.valorMinimo },
  )
  const maoDeObra = validos.reduce((s, i) => s + i.calculado.maoDeObra, 0)
  return { ...totais, lucro: maoDeObra - totais.desconto + totais.ajusteMinimo, itensValidos: validos.length }
}

const dois = (n: number) => String(n).padStart(2, '0')
function partesData(iso: string): [number, number, number] {
  const [a, m, d] = iso.split('-').map(Number)
  return [a, m, d]
}

export function validadeAte(o: Orcamento): string {
  const [a, m, d] = partesData(o.data)
  const dt = new Date(a, m - 1, d + o.validadeDias)
  return `${dt.getFullYear()}-${dois(dt.getMonth() + 1)}-${dois(dt.getDate())}`
}

export function formatarData(iso: string): string {
  const [a, m, d] = partesData(iso)
  return `${dois(d)}/${dois(m)}/${a}`
}

export function prazoPadrao(o: Orcamento, produtos: Produto[], cfg: ConfigOrcamento): string {
  const dias = o.itens
    .map((i) => (i.entrada.produtoId === null ? undefined : produtos.find((p) => p.id === i.entrada.produtoId)?.prazoDias))
    .filter((d): d is number => d !== undefined)
  if (dias.length === 0) return ''
  return cfg.modeloPrazo.replace(/\{dias\}/g, String(Math.max(...dias)))
}

export function telefoneWhatsapp(telefone: string): string | null {
  let d = telefone.replace(/\D/g, '')
  if (d.startsWith('55') && d.length - 2 >= 10 && d.length - 2 <= 11) d = d.slice(2)
  if (d.length < 10 || d.length > 11) return null
  return '55' + d
}

export function linkWhatsapp(telefone: string, mensagem: string): string | null {
  const t = telefoneWhatsapp(telefone)
  return t === null ? null : `https://wa.me/${t}?text=${encodeURIComponent(mensagem)}`
}

export function mensagemWhatsapp(modelo: string, o: Orcamento, total: Centavos): string {
  const primeiro = o.cliente.nome.trim().split(/\s+/)[0] || 'tudo bem'
  return modelo
    .replace(/\{cliente\}/g, primeiro).replace(/\{os\}/g, o.os === null ? '' : String(o.os))
    .replace(/\{total\}/g, formatarReais(total))
}

export function nomeArquivoPdf(o: Orcamento): string {
  const nome = o.cliente.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '')
  return nome === '' ? `Orcamento-${o.os}.pdf` : `Orcamento-${o.os}-${nome}.pdf`
}

export function recalcular(o: Orcamento, cad: Cadastro): { orcamento: Orcamento; diferencas: Diferenca[] } {
  const diferencas: Diferenca[] = []
  const itens = o.itens.map((i) => {
    if (i.entrada.produtoId === null || i.entrada.precoManual !== null) return i
    const novo = calcularItem(i.entrada, cad)
    if (novo.total === null) {
      // sem preço válido hoje: mantém o item congelado e avisa
      diferencas.push({ chave: i.chave, descricao: i.descricao, antes: i.calculado.total, depois: null })
      return i
    }
    const editou = i.descricao !== i.calculado.descricao
    if (novo.total !== i.calculado.total) {
      diferencas.push({ chave: i.chave, descricao: i.descricao, antes: i.calculado.total, depois: novo.total })
    }
    return { ...i, calculado: novo, descricao: editou ? i.descricao : novo.descricao }
  })
  return { orcamento: { ...o, itens, valorMinimo: cad.config.valorMinimo }, diferencas }
}
