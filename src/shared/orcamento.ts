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
  /** Marca d'água "CONFIDENCIAL" no PDF do cliente (projetos nossos); ausente = sem marca. */
  marcaDagua?: boolean
  /** Datas gravadas pelo sistema (só leitura; salvarOrcamento não as grava). */
  aprovadoEm?: string | null; entregueEm?: string | null; canceladoEm?: string | null; ultimoEnvio?: string | null
}
export interface ConfigOrcamento {
  proximaOs: number; validadeDias: number; formasPagamento: string[]; modeloPrazo: string; mensagemWhatsapp: string
  diasParado: number; mensagemRetorno: string
}
export interface ItemListaOrcamento {
  id: number; os: number; data: string; clienteId: number | null; clienteNome: string; telefone: string
  atendente: string; status: StatusOrcamento; total: Centavos; resumoItens: string
  ultimoEnvio: string | null; aprovadoEm: string | null; entregueEm: string | null; validadeDias: number
}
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
  // lucro = % sobre o material (maoDeObra) + mão de obra em R$ (fica com os donos)
  const lucro = validos.reduce((s, i) => s + i.calculado.maoDeObra + (i.calculado.maoDeObraValor ?? 0), 0)
  return { ...totais, lucro: lucro - totais.desconto + totais.ajusteMinimo, itensValidos: validos.length }
}

/** Para onde vai o total: material, instalação + arte e o resto (lucro + mão de obra, com mínimo, arredondamento e desconto). */
export function divisaoValor(o: Orcamento, r: Resumo): { maoDeObra: Centavos; material: Centavos; extras: Centavos } {
  const validos = o.itens.filter((i) => i.calculado.total !== null)
  const material = Math.round(validos.reduce((s, i) => s + i.calculado.material, 0))
  const extras = validos.reduce((s, i) => s + i.calculado.instalacao + i.calculado.arte, 0)
  return { maoDeObra: Math.max(0, r.total - material - extras), material, extras }
}

const dois = (n: number) => String(n).padStart(2, '0')

/** Data de hoje no relógio local, AAAA-MM-DD. */
export function hojeLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}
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

/** OS com no mínimo 3 dígitos (1 → "001"); no banco continua inteira. */
export function formatarOs(os: number): string {
  return String(os).padStart(3, '0')
}

/**
 * Busca pelo número da OS como número, não como texto: "87" e "087" acham a 87; "8" acha 8, 80–89, 800…;
 * só zeros ("0", "00") não acha nada (antes "0" achava toda OS abaixo de 100 por causa do "087").
 */
export function buscaCasaOs(os: number, busca: string): boolean {
  const q = busca.trim()
  if (!/^\d+$/.test(q) || Number(q) === 0) return false
  return String(os).startsWith(q) || formatarOs(os).startsWith(q) || Number(q) === os
}

/** Aprovado (em produção ou entregue), o orçamento vira Ordem de Serviço com o mesmo número. */
export function ehOs(status: StatusOrcamento): boolean {
  return status === 'producao' || status === 'entregue'
}

export function linkWhatsapp(telefone: string, mensagem: string): string | null {
  const t = telefoneWhatsapp(telefone)
  return t === null ? null : `https://wa.me/${t}?text=${encodeURIComponent(mensagem)}`
}

export function mensagemWhatsapp(modelo: string, o: Orcamento, total: Centavos): string {
  const primeiro = o.cliente.nome.trim().split(/\s+/)[0] || 'tudo bem'
  return modelo
    .replace(/\{cliente\}/g, primeiro).replace(/\{os\}/g, o.os === null ? '' : formatarOs(o.os))
    .replace(/\{total\}/g, formatarReais(total))
}

export function nomeArquivoPdf(o: Orcamento): string {
  const nome = o.cliente.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '')
  const os = o.os === null ? '' : `-${formatarOs(o.os)}`
  const tipo = ehOs(o.status) ? 'OS' : 'Orcamento'
  return nome === '' ? `${tipo}${os}.pdf` : `${tipo}${os}-${nome}.pdf`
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

export const ROTULO_STATUS: Record<StatusOrcamento, string> = {
  aguardando: 'Aguardando', producao: 'Em produção', entregue: 'Entregue', cancelado: 'Cancelado',
}

const TRANSICOES: Record<StatusOrcamento, StatusOrcamento[]> = {
  aguardando: ['producao', 'cancelado'],
  producao: ['entregue', 'cancelado', 'aguardando'],
  entregue: [],
  cancelado: ['aguardando'],
}
export function podeMudarStatus(de: StatusOrcamento, para: StatusOrcamento): boolean {
  return TRANSICOES[de].includes(para)
}

/** Data local AAAA-MM-DD de uma data pura ou de um ISO com hora. */
export function dataLocal(iso: string): string {
  if (!iso.includes('T')) return iso
  const d = new Date(iso)
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

/** Dia local em que o pedido foi aprovado: aprovado_em, senão entregue_em, senão a data do orçamento. */
export function dataAprovacao(o: { aprovadoEm: string | null; entregueEm: string | null; data: string }): string {
  return dataLocal(o.aprovadoEm ?? o.entregueEm ?? o.data)
}

/** Dias de calendário entre duas datas locais (sem deriva de horário de verão). */
export function diasEntre(deIso: string, ateIso: string): number {
  const [a1, m1, d1] = partesData(dataLocal(deIso))
  const [a2, m2, d2] = partesData(dataLocal(ateIso))
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000)
}

export function diasParado(o: ItemListaOrcamento, hoje: string): number | null {
  return o.status === 'aguardando' ? diasEntre(o.ultimoEnvio ?? o.data, hoje) : null
}

export function estaParado(o: ItemListaOrcamento, hoje: string, cfg: ConfigOrcamento): boolean {
  const d = diasParado(o, hoje)
  return d !== null && d > cfg.diasParado
}

export function estaVencido(o: { data: string; validadeDias: number; status: StatusOrcamento }, hoje: string): boolean {
  return o.status === 'aguardando' && diasEntre(o.data, hoje) > o.validadeDias
}

/** Passou da validade só pela idade, em qualquer status: vale para avisar ao duplicar (a cópia nasce com a data de hoje). */
export function passouDaValidade(o: { data: string; validadeDias: number }, hoje: string): boolean {
  return diasEntre(o.data, hoje) > o.validadeDias
}

export function mensagemRetorno(modelo: string, o: ItemListaOrcamento): string {
  const primeiro = o.clienteNome.trim().split(/\s+/)[0] || 'tudo bem'
  return modelo
    .replace(/\{cliente\}/g, primeiro).replace(/\{os\}/g, formatarOs(o.os)).replace(/\{total\}/g, formatarReais(o.total))
}

export interface NumerosInicio {
  aguardando: number; valorAguardando: Centavos; parados: number; valorParados: Centavos
  producao: number; aprovadosMes: number; taxaFechamentoMes: number
}
export function numerosInicio(lista: ItemListaOrcamento[], hoje: string, cfg: ConfigOrcamento): NumerosInicio {
  const mes = hoje.slice(0, 7)
  const aguardando = lista.filter((o) => o.status === 'aguardando')
  const parados = aguardando.filter((o) => estaParado(o, hoje, cfg))
  const soma = (xs: ItemListaOrcamento[]): Centavos => xs.reduce((s, o) => s + o.total, 0)
  const aprovadosMes = lista.filter((o) => (o.status === 'producao' || o.status === 'entregue') && dataAprovacao(o).slice(0, 7) === mes).length
  const criados = lista.filter((o) => o.status !== 'cancelado' && o.data.slice(0, 7) === mes).length
  return {
    aguardando: aguardando.length, valorAguardando: soma(aguardando), parados: parados.length, valorParados: soma(parados),
    producao: lista.filter((o) => o.status === 'producao').length, aprovadosMes,
    taxaFechamentoMes: criados === 0 ? 0 : Math.round((aprovadosMes / criados) * 100),
  }
}

export interface NumerosCliente { orcado: Centavos; aprovado: Centavos; fechados: number; total: number; ultimoPedido: string | null }
export function numerosCliente(lista: ItemListaOrcamento[]): NumerosCliente {
  const ativos = lista.filter((o) => o.status !== 'cancelado')
  const fechados = ativos.filter((o) => o.status === 'producao' || o.status === 'entregue')
  const datas = ativos.filter((o) => o.aprovadoEm !== null).map((o) => dataLocal(o.aprovadoEm as string)).sort()
  return {
    orcado: ativos.reduce((s, o) => s + o.total, 0), aprovado: fechados.reduce((s, o) => s + o.total, 0),
    fechados: fechados.length, total: ativos.length, ultimoPedido: datas.length === 0 ? null : datas[datas.length - 1],
  }
}
