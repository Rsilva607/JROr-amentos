import { dataAprovacao, dataLocal, formatarData, formatarOs, resumir } from './orcamento'
import type { Orcamento, StatusOrcamento } from './orcamento'
import type { Centavos, Config } from './motor/tipos'

export { dataAprovacao }

export interface Periodo { de: string; ate: string }

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const dois = (n: number) => String(n).padStart(2, '0')

export function periodoDoMes(ano: number, mes: number): Periodo {
  const ultimo = new Date(ano, mes, 0).getDate()
  return { de: `${ano}-${dois(mes)}-01`, ate: `${ano}-${dois(mes)}-${dois(ultimo)}` }
}

/** Os `n` meses de calendário terminando no mês de `p.de`, do mais antigo ao mais novo. */
export function mesesAte(p: Periodo, n: number): Periodo[] {
  const [a, m] = p.de.split('-').map(Number)
  return Array.from({ length: n }, (_, k) => {
    const d = new Date(a, m - n + k, 1)
    return periodoDoMes(d.getFullYear(), d.getMonth() + 1)
  })
}

export function rotuloPeriodo(p: Periodo): string {
  const [a, m] = p.de.split('-').map(Number)
  const mes = periodoDoMes(a, m)
  if (p.de === mes.de && p.ate === mes.ate) return `${MESES[m - 1]} de ${a}`
  return `${formatarData(p.de)} a ${formatarData(p.ate)}`
}

export function noPeriodo(dia: string, p: Periodo): boolean {
  return dia >= p.de && dia <= p.ate
}

/** Um orçamento aprovado, já lido do banco. */
export interface PedidoRelatorio {
  orcamento: Orcamento; aprovadoEm: string | null; entregueEm: string | null
  categoriaDoItem: (string | null)[]
}
export interface OrcadoRelatorio { atendente: string; data: string; total: Centavos; status: StatusOrcamento }
export interface DadosRelatorio {
  periodo: Periodo; aprovados: PedidoRelatorio[]; orcados: OrcadoRelatorio[]
  fornecedorDoMaterial: Record<number, string>
  config: Config
}
export interface LinhaPedido {
  id: number; os: number; aprovado: string; clienteNome: string; telefone: string; resumoItens: string; atendente: string
  status: 'producao' | 'entregue'; total: Centavos; material: Centavos; instalacaoArte: Centavos; lucro: Centavos
}
export interface Relatorio {
  periodo: Periodo
  aprovados: number; orcados: number; taxaFechamento: number
  orcadoValor: Centavos
  faturamento: Centavos; material: Centavos; instalacaoArte: Centavos; lucro: Centavos
  /** Gasto por fornecedor: material comprado + terceirizado = valor. */
  porFornecedor: { nome: string; material: Centavos; terceirizado: Centavos; valor: Centavos }[]
  servicos: { categoria: string; pedidos: number; valor: Centavos }[]
  clientes: { nome: string; pedidos: number; valor: Centavos }[]
  atendentes: { nome: string; orcados: number; aprovados: number; taxa: number; valor: Centavos }[]
  pedidos: LinhaPedido[]
}

const SEM_FORNECEDOR = 'Sem fornecedor'
const ACABAMENTOS = 'Acabamentos'
const PRECO_LIVRE = 'Preço livre'

const taxa = (aprovados: number, orcados: number) => (orcados === 0 ? 0 : Math.round((aprovados / orcados) * 100))
const soma = (acc: Map<string, number>, chave: string, valor: number) => acc.set(chave, (acc.get(chave) ?? 0) + valor)
const porValor = <T extends { valor: number; nome: string }>(a: T, b: T) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR')

/** Material do item distribuído por fornecedor; a sobra do arredondamento vai para a maior linha com fornecedor. */
function materialPorFornecedor(
  it: Orcamento['itens'][number], fornecedores: Record<number, string>, acc: Map<string, number>, terc: Map<string, number>,
): void {
  // o terceirizado vai inteiro no fornecedor dele, fora da conta das linhas de material comprado
  const t = it.calculado.terceirizado
  if (t) soma(terc, t.fornecedorNome, t.custo)
  const linhas = it.calculado.linhas.filter((l) => !l.terceirizado).map((l) => ({
    nome: l.materialId === null ? ACABAMENTOS : fornecedores[l.materialId] ?? SEM_FORNECEDOR,
    comFornecedor: l.materialId !== null, valor: Math.round(l.custo),
  }))
  const sobra = Math.round(it.calculado.material) - (t?.custo ?? 0) - linhas.reduce((s, l) => s + l.valor, 0)
  if (sobra !== 0) {
    const maior = linhas.reduce<(typeof linhas)[number] | null>((m, l) => (l.comFornecedor && (m === null || l.valor > m.valor) ? l : m), null)
    if (maior) maior.valor += sobra
    else linhas.push({ nome: SEM_FORNECEDOR, comFornecedor: false, valor: sobra })
  }
  for (const l of linhas) soma(acc, l.nome, l.valor)
}

export function montarRelatorio(d: DadosRelatorio): Relatorio {
  const aprovados = d.aprovados
    .filter((p) => (p.orcamento.status === 'producao' || p.orcamento.status === 'entregue')
      && noPeriodo(dataAprovacao({ aprovadoEm: p.aprovadoEm, entregueEm: p.entregueEm, data: p.orcamento.data }), d.periodo))
    .map((p) => ({ p, dia: dataAprovacao({ aprovadoEm: p.aprovadoEm, entregueEm: p.entregueEm, data: p.orcamento.data }) }))
    .sort((a, b) => (a.p.aprovadoEm ?? a.dia).localeCompare(b.p.aprovadoEm ?? b.dia) || (a.p.orcamento.id ?? 0) - (b.p.orcamento.id ?? 0))
  const orcados = d.orcados.filter((o) => o.status !== 'cancelado' && noPeriodo(dataLocal(o.data), d.periodo))

  const fornecedores = new Map<string, number>()
  const terceirizados = new Map<string, number>()
  const servicos = new Map<string, { pedidos: number; valor: number }>()
  const clientes = new Map<string, { nome: string; pedidos: number; valor: number }>()
  const pedidos: LinhaPedido[] = aprovados.map(({ p, dia }) => {
    const o = p.orcamento
    const r = resumir(o, o.valorMinimo !== undefined ? { ...d.config, valorMinimo: o.valorMinimo } : d.config)
    const validos = o.itens.map((it, i) => ({ it, i })).filter(({ it }) => it.calculado.total !== null)
    const instalacaoArte = validos.reduce((s, { it }) => s + it.calculado.instalacao + it.calculado.arte, 0)
    // material = Σ round(material do item); a identidade fecha por construção e qualquer sobra cai aqui
    const material = r.total - instalacaoArte - r.lucro
    for (const { it } of validos) materialPorFornecedor(it, d.fornecedorDoMaterial, fornecedores, terceirizados)
    const dosItens = new Set<string>()
    for (const { it, i } of validos) {
      const cat = p.categoriaDoItem[i] ?? PRECO_LIVRE
      const s = servicos.get(cat) ?? { pedidos: 0, valor: 0 }
      if (!dosItens.has(cat)) { s.pedidos++; dosItens.add(cat) }
      s.valor += it.calculado.total as number
      servicos.set(cat, s)
    }
    const nome = o.cliente.nome.trim()
    const c = clientes.get(nome.toLowerCase()) ?? { nome, pedidos: 0, valor: 0 }
    c.pedidos++
    c.valor += r.total
    clientes.set(nome.toLowerCase(), c)
    return {
      id: o.id as number, os: o.os as number, aprovado: dia, clienteNome: o.cliente.nome, telefone: o.cliente.telefone,
      resumoItens: o.itens.map((it) => it.descricao).join(', '), atendente: o.atendente,
      status: o.status as 'producao' | 'entregue', total: r.total, material, instalacaoArte, lucro: r.lucro,
    }
  })

  const nomesAtendentes = new Set([...orcados.map((o) => o.atendente), ...pedidos.map((p) => p.atendente)])
  const atendentes = [...nomesAtendentes].map((nome) => {
    const meus = pedidos.filter((p) => p.atendente === nome)
    const n = orcados.filter((o) => o.atendente === nome).length
    return { nome, orcados: n, aprovados: meus.length, taxa: taxa(meus.length, n), valor: meus.reduce((s, p) => s + p.total, 0) }
  }).sort(porValor)

  return {
    periodo: d.periodo,
    aprovados: pedidos.length, orcados: orcados.length, taxaFechamento: taxa(pedidos.length, orcados.length),
    orcadoValor: orcados.reduce((s, o) => s + o.total, 0),
    faturamento: pedidos.reduce((s, p) => s + p.total, 0), material: pedidos.reduce((s, p) => s + p.material, 0),
    instalacaoArte: pedidos.reduce((s, p) => s + p.instalacaoArte, 0), lucro: pedidos.reduce((s, p) => s + p.lucro, 0),
    porFornecedor: [...new Set([...fornecedores.keys(), ...terceirizados.keys()])]
      .map((nome) => {
        const material = fornecedores.get(nome) ?? 0
        const terceirizado = terceirizados.get(nome) ?? 0
        return { nome, material, terceirizado, valor: material + terceirizado }
      })
      .filter((f) => f.material !== 0 || f.terceirizado !== 0).sort(porValor),
    servicos: [...servicos].map(([categoria, s]) => ({ categoria, ...s })).sort((a, b) => b.valor - a.valor || a.categoria.localeCompare(b.categoria, 'pt-BR')),
    clientes: [...clientes.values()].sort(porValor).slice(0, 5),
    atendentes, pedidos,
  }
}

/** Todos os pedidos aprovados (producao/entregue), de qualquer data: o caixa filtra pelas datas do dinheiro. */
export interface DadosCaixa { periodo: Periodo; pedidos: PedidoRelatorio[]; config: Config }
export interface MovimentoCaixa {
  dia: string; id: number; os: number; clienteNome: string
  tipo: 'entrada' | 'restante'; entradaPct: number; valor: Centavos
}
export interface AReceber { id: number; os: number; clienteNome: string; aprovado: string; falta: Centavos }
export interface Caixa {
  periodo: Periodo
  recebido: Centavos
  entradas: { valor: Centavos; pedidos: number }
  restantes: { valor: Centavos; pedidos: number }
  /** Dinheiro que entrou no período, por dia (e OS). */
  movimentos: MovimentoCaixa[]
  /** Fica para o mês que vem: aprovados até o fim do período e não entregues até lá. */
  aReceber: AReceber[]; aReceberTotal: Centavos
  /** 6 meses até o período, do mais antigo ao mais novo. */
  historico: { periodo: Periodo; entradas: Centavos; restantes: Centavos }[]
}

/**
 * Dinheiro que entrou de verdade: a entrada no dia da aprovação e o restante no dia em que foi marcado Entregue
 * (entregue antigo sem entregueEm: no dia da aprovação). Cancelado fica fora de tudo.
 */
export function montarCaixa(d: DadosCaixa): Caixa {
  const pedidos = d.pedidos
    .filter((p) => p.orcamento.status === 'producao' || p.orcamento.status === 'entregue')
    .map((p) => {
      const o = p.orcamento
      const r = resumir(o, d.config)
      const aprovado = dataAprovacao({ aprovadoEm: p.aprovadoEm, entregueEm: p.entregueEm, data: o.data })
      const entregue = p.entregueEm ? dataLocal(p.entregueEm) : o.status === 'entregue' ? aprovado : null
      return { o, r, aprovado, entregue }
    })
  const todos: MovimentoCaixa[] = pedidos.flatMap(({ o, r, aprovado, entregue }) => {
    const base = { id: o.id as number, os: o.os as number, clienteNome: o.cliente.nome, entradaPct: o.entradaPct }
    const ms: MovimentoCaixa[] = []
    if (r.entrada > 0) ms.push({ ...base, dia: aprovado, tipo: 'entrada', valor: r.entrada })
    if (entregue !== null && r.restante > 0) ms.push({ ...base, dia: entregue, tipo: 'restante', valor: r.restante })
    return ms
  }).sort((a, b) => a.dia.localeCompare(b.dia) || a.os - b.os || (a.tipo === 'entrada' ? -1 : 1))
  const somaTipo = (ms: MovimentoCaixa[], tipo: MovimentoCaixa['tipo']) => ms.filter((m) => m.tipo === tipo).reduce((s, m) => s + m.valor, 0)
  const movimentos = todos.filter((m) => noPeriodo(m.dia, d.periodo))
  const aReceber = pedidos
    .filter(({ r, aprovado, entregue }) => r.restante > 0 && aprovado <= d.periodo.ate && (entregue === null || entregue > d.periodo.ate))
    .map(({ o, r, aprovado }) => ({ id: o.id as number, os: o.os as number, clienteNome: o.cliente.nome, aprovado, falta: r.restante }))
    .sort((a, b) => a.aprovado.localeCompare(b.aprovado) || a.os - b.os)
  const entradas = movimentos.filter((m) => m.tipo === 'entrada')
  const restantes = movimentos.filter((m) => m.tipo === 'restante')
  return {
    periodo: d.periodo,
    recebido: movimentos.reduce((s, m) => s + m.valor, 0),
    entradas: { valor: somaTipo(entradas, 'entrada'), pedidos: entradas.length },
    restantes: { valor: somaTipo(restantes, 'restante'), pedidos: restantes.length },
    movimentos, aReceber, aReceberTotal: aReceber.reduce((s, a) => s + a.falta, 0),
    historico: mesesAte(d.periodo, 6).map((p) => {
      const doMes = todos.filter((m) => noPeriodo(m.dia, p))
      return { periodo: p, entradas: somaTipo(doMes, 'entrada'), restantes: somaTipo(doMes, 'restante') }
    }),
  }
}

const reais = (c: Centavos) => (c / 100).toFixed(2).replace('.', ',')
function campo(v: string | number): string {
  const t = String(v)
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

export function csvRelatorio(r: Relatorio): string {
  const secoes: (string | number)[][][] = [
    [['Relatório', rotuloPeriodo(r.periodo)]],
    [
      ['Resumo', 'Valor'],
      ['Pedidos aprovados', r.aprovados], ['Orçamentos criados', r.orcados], ['Taxa de fechamento (%)', r.taxaFechamento],
      ['Orçado', reais(r.orcadoValor)], ['Faturamento', reais(r.faturamento)], ['Material', reais(r.material)],
      ['Instalação e arte', reais(r.instalacaoArte)], ['Lucro', reais(r.lucro)],
    ],
    [['Fornecedor', 'Gasto estimado'], ...r.porFornecedor.map((f) => [f.nome, reais(f.valor)])],
    [['Serviço', 'Pedidos', 'Valor'], ...r.servicos.map((s) => [s.categoria, s.pedidos, reais(s.valor)])],
    [['Cliente', 'Pedidos', 'Valor'], ...r.clientes.map((c) => [c.nome, c.pedidos, reais(c.valor)])],
    [['Atendente', 'Orçados', 'Aprovados', 'Fechamento (%)', 'Valor'], ...r.atendentes.map((a) => [a.nome, a.orcados, a.aprovados, a.taxa, reais(a.valor)])],
    [
      ['OS', 'Aprovado em', 'Cliente', 'Telefone', 'Itens', 'Atendente', 'Situação', 'Total', 'Material', 'Instalação e arte', 'Lucro'],
      ...r.pedidos.map((p) => [
        formatarOs(p.os), formatarData(p.aprovado), p.clienteNome, p.telefone, p.resumoItens, p.atendente,
        p.status === 'entregue' ? 'Entregue' : 'Em produção', reais(p.total), reais(p.material), reais(p.instalacaoArte), reais(p.lucro),
      ]),
    ],
  ]
  return '﻿' + secoes.map((s) => s.map((l) => l.map(campo).join(';')).join('\r\n')).join('\r\n\r\n') + '\r\n'
}
