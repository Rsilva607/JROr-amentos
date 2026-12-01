import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { precoPorM2 } from '@shared/detalhe'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { entradaPadrao } from '@shared/motor/orcamento'
import type { Produto } from '@shared/motor/tipos'
import {
  dataAprovacao, diasEntre, diasParado, ehOs, estaParado, estaVencido, hojeLocal, linkWhatsapp, mensagemRetorno, mensagemWhatsapp,
  itemDoCalculo, numerosCliente, numerosInicio, orcamentoVazio, podeMudarStatus, prazoPadrao, resumir, ROTULO_STATUS,
} from '@shared/orcamento'
import type { ConfigOrcamento, ItemListaOrcamento, Orcamento, StatusOrcamento } from '@shared/orcamento'
import { temCamiseta } from '@shared/ficha'
import { mesesAte, montarRelatorio, periodoDoMes, rotuloPeriodo } from '@shared/relatorios'
import { variacaoPct } from '@shared/visual'
import type { Repositorio } from './db/repositorio'
import { rotaConsulta } from './app-consulta'

/**
 * Telas do app Android já montadas pelo PC: o app só desenha. As contas (totais, parados, mensagens do WhatsApp)
 * são as mesmas funções do programa, então o celular nunca mostra um número diferente do computador.
 */
const STATUS: StatusOrcamento[] = ['aguardando', 'producao', 'entregue', 'cancelado']

function item(o: ItemListaOrcamento, hoje: string, cfg: ConfigOrcamento): Record<string, unknown> {
  return {
    id: o.id, os: o.os, data: o.data, clienteId: o.clienteId, cliente: o.clienteNome || 'sem nome', telefone: o.telefone,
    atendente: o.atendente, status: o.status, rotulo: ROTULO_STATUS[o.status], total: o.total, totalTexto: formatarReais(o.total),
    resumo: o.resumoItens, diasParado: diasParado(o, hoje), parado: estaParado(o, hoje, cfg), vencido: estaVencido(o, hoje),
    diasProducao: o.status === 'producao' ? diasEntre(dataAprovacao(o), hoje) : null,
  }
}

/** Mesma entrada inicial do PC (renderer/src/cadastro.ts): medida padrão do produto, 1 unidade, lote escolhido depois. */
function entradaInicial(p: Produto): ItemEntrada {
  const lote = p.componentes.some((c) => c.regra.tipo === 'lote')
  return {
    produtoId: p.id, quantidade: lote ? null : 1,
    larguraCm: p.pedeMedida ? p.larguraPadraoCm : null, alturaCm: p.pedeMedida ? p.alturaPadraoCm : null, loteQtd: null,
    acabamentos: [], instalacao: 0, arte: 0, maoDeObraPct: null, precoAlvo: null, precoManual: null,
    cobrarChapaInteira: false, descricaoLivre: null,
  }
}

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')

function resumoTexto(o: Orcamento, repo: Repositorio): Record<string, unknown> {
  const r = resumir(o, repo.lerConfig())
  return {
    subtotal: formatarReais(r.subtotal), desconto: r.desconto > 0 ? formatarReais(r.desconto) : null,
    minimo: r.minimoAplicado ? formatarReais(r.ajusteMinimo) : null, total: formatarReais(r.total), totalCentavos: r.total,
    entrada: formatarReais(r.entrada), entradaPct: o.entradaPct, restante: formatarReais(r.restante),
    lucro: formatarReais(r.lucro), lucroPct: r.total > 0 ? Math.round((r.lucro / r.total) * 100) : null,
  }
}

/** O que o Simulador do PC mostra ao lado do preço: por m² e para onde vai o dinheiro (lucro = o resto, com a mão de obra em R$). */
function simulacao(e: ItemEntrada, c: ReturnType<typeof calcularItem>): Record<string, unknown> {
  const m2 = precoPorM2(e, c.total)
  if (c.total === null || c.total <= 0) return { porM2Texto: null, divisao: null }
  const mo = c.total - c.material - c.arte - c.instalacao
  return {
    porM2Texto: m2 === null ? null : formatarReais(m2),
    divisao: {
      maoDeObra: formatarReais(mo), maoDeObraPct: Math.round((mo / c.total) * 100), abaixoDoCusto: mo < 0,
      material: formatarReais(Math.round(c.material)), arte: c.arte > 0 ? formatarReais(c.arte) : null,
      instalacao: c.instalacao > 0 ? formatarReais(c.instalacao) : null,
    },
  }
}

const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const pctDe = (parte: number, todo: number): number => (todo > 0 ? Math.round((parte / todo) * 100) : 0)
const proximoMes = (mes: string, k: number): string => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + k, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Relatório de um mês como a tela Relatórios do PC (mesmo montarRelatorio), com os 6 meses até ele para o gráfico. */
function relatorioMes(repo: Repositorio, mes: string, hoje: string): Record<string, unknown> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Error('Mês não encontrado')
  const periodo = periodoDoMes(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)))
  const meses = mesesAte(periodo, 6)
  const rels = meses.map((p) => montarRelatorio(repo.dadosRelatorio(p)))
  const r = rels[rels.length - 1]
  const ant = rels[rels.length - 2]
  const icones = new Map(repo.listarCategorias().map((c) => [c.nome, c.icone]))
  const maxServ = Math.max(1, ...r.servicos.map((s) => s.valor))
  const fornecedores = r.porFornecedor.length > 5
    ? [...r.porFornecedor.slice(0, 4), { nome: 'Outros', valor: r.porFornecedor.slice(4).reduce((s, f) => s + f.valor, 0) }]
    : r.porFornecedor
  return {
    mes, rotulo: rotuloPeriodo(periodo), de: periodo.de, ate: periodo.ate, mesAnterior: proximoMes(mes, -1),
    proximo: proximoMes(mes, 1) <= hoje.slice(0, 7) ? proximoMes(mes, 1) : null, nomeAnterior: MES_CURTO[Number(meses[4].de.slice(5, 7)) - 1],
    faturamento: formatarReais(r.faturamento), faturamentoAnterior: formatarReais(ant.faturamento), varFaturamento: variacaoPct(r.faturamento, ant.faturamento),
    lucro: formatarReais(r.lucro), lucroNegativo: r.lucro < 0, lucroPct: pctDe(r.lucro, r.faturamento), varLucro: variacaoPct(r.lucro, ant.lucro),
    aprovados: r.aprovados, orcados: r.orcados, taxa: r.taxaFechamento, taxaAnterior: ant.taxaFechamento,
    material: formatarReais(r.material), instalacaoArte: formatarReais(r.instalacaoArte),
    historico: rels.map((x, i) => ({ mes: MES_CURTO[Number(meses[i].de.slice(5, 7)) - 1], faturamento: x.faturamento, lucro: Math.max(0, Math.min(x.lucro, x.faturamento)) })),
    dinheiro: r.faturamento > 0 ? [
      { rotulo: 'Lucro', valor: formatarReais(r.lucro), pct: pctDe(r.lucro, r.faturamento) },
      { rotulo: 'Material', valor: formatarReais(Math.max(0, r.material)), pct: pctDe(Math.max(0, r.material), r.faturamento) },
      { rotulo: 'Instalação e arte', valor: formatarReais(Math.max(0, r.instalacaoArte)), pct: pctDe(Math.max(0, r.instalacaoArte), r.faturamento) },
    ] : [],
    servicos: r.servicos.map((s) => ({ categoria: s.categoria, icone: icones.get(s.categoria) ?? '', pedidos: s.pedidos, valor: formatarReais(s.valor), fracao: s.valor / maxServ })),
    fornecedores: fornecedores.map((f) => ({ nome: f.nome, valor: formatarReais(f.valor), pct: pctDe(f.valor, r.material) })),
    clientes: r.clientes.map((c) => ({ nome: c.nome, pedidos: c.pedidos, valor: formatarReais(c.valor) })),
    atendentes: r.atendentes.map((a) => ({ nome: a.nome, orcados: a.orcados, aprovados: a.aprovados, taxa: a.taxa, valor: formatarReais(a.valor) })),
    pedidos: r.pedidos.map((p) => ({
      id: p.id, os: p.os, aprovado: p.aprovado, cliente: p.clienteNome, resumo: p.resumoItens, status: p.status, rotulo: ROTULO_STATUS[p.status],
      total: formatarReais(p.total), lucro: formatarReais(p.lucro),
    })),
  }
}

/** Rotas que recebem dados do app (montar orçamento). O corpo já veio do celular autenticado pelo PIN. */
export function rotaAppPost(repo: Repositorio, caminho: string, corpo: unknown): unknown {
  const b = (corpo ?? {}) as Record<string, unknown>
  if (caminho === '/api/app/calcular') {
    const cad = repo.carregarCadastro()
    const e = b.entrada as ItemEntrada
    const c = calcularItem(e, cad)
    const p = e.produtoId === null ? null : cad.produtos.get(e.produtoId) ?? null
    return {
      calculado: c, totalTexto: c.total === null ? null : formatarReais(c.total),
      unitarioTexto: c.unitario === null ? null : formatarReais(c.unitario), descricao: c.descricao, avisos: c.avisos,
      maoDeObraPct: num(c.maoDeObraPct), sugestaoQtd: c.sugestaoQtd, chapa: c.encaixe?.tipo === 'chapa',
      folhas: c.encaixe?.tipo === 'folha' ? (c.encaixe.resultado as { folhas: number }).folhas : null,
      item: c.total === null ? null : itemDoCalculo(e, c, p),
      ...simulacao(e, c),
    }
  }
  if (caminho === '/api/app/previa') {
    // prazo e entrada seguem os produtos até a pessoa mexer neles (igual ao PC)
    let o = b.orcamento as Orcamento
    const produtos = [...repo.carregarCadastro().produtos.values()]
    if (b.prazoEditado !== true) o = { ...o, prazo: prazoPadrao(o, produtos, repo.lerConfigOrcamento()) }
    if (b.entradaEditada !== true) {
      const usados = o.itens.flatMap((i) => (i.entrada.produtoId === null ? [] : produtos.filter((p) => p.id === i.entrada.produtoId)))
      o = { ...o, entradaPct: entradaPadrao(usados) }
    }
    return { prazo: o.prazo, entradaPct: o.entradaPct, resumo: resumoTexto(o, repo) }
  }
  return undefined
}

export function rotaApp(repo: Repositorio, caminho: string, u: URL): unknown {
  const hoje = hojeLocal()
  const cfg = repo.lerConfigOrcamento()
  let m: RegExpExecArray | null

  if (caminho === '/api/app/inicio') {
    const lista = repo.listarOrcamentos()
    const n = numerosInicio(lista, hoje, cfg)
    const parados = lista.filter((o) => estaParado(o, hoje, cfg)).sort((a, b) => (diasParado(b, hoje) ?? 0) - (diasParado(a, hoje) ?? 0))
    const producao = lista.filter((o) => o.status === 'producao').sort((a, b) => (a.aprovadoEm ?? '').localeCompare(b.aprovadoEm ?? ''))
    return {
      numeros: { ...n, valorAguardandoTexto: formatarReais(n.valorAguardando), valorParadosTexto: formatarReais(n.valorParados) },
      diasParadoConfig: cfg.diasParado,
      parados: parados.map((o) => ({ ...item(o, hoje, cfg), whatsapp: linkWhatsapp(o.telefone, mensagemRetorno(cfg.mensagemRetorno, o)) })),
      producao: producao.map((o) => item(o, hoje, cfg)),
    }
  }

  if (caminho === '/api/app/orcamentos') {
    const lista = repo.listarOrcamentos().map((o) => item(o, hoje, cfg))
    const contagem = Object.fromEntries(STATUS.map((s) => [s, lista.filter((o) => o.status === s).length]))
    return { lista, contagem }
  }

  if ((m = /^\/api\/app\/orcamento\/(\d+)$/.exec(caminho))) {
    const o = repo.lerOrcamento(Number(m[1]))
    const r = resumir(o, repo.lerConfig())
    const itens = o.itens.map((i) => ({
      descricao: i.descricao, qtd: i.entrada.quantidade, total: i.calculado.total,
      totalTexto: i.calculado.total === null ? 'sem preço' : formatarReais(i.calculado.total),
      unitarioTexto: i.calculado.unitario === null || i.ocultarUnitario ? null : formatarReais(i.calculado.unitario),
    }))
    return {
      id: o.id, os: o.os, data: o.data, status: o.status, rotulo: ROTULO_STATUS[o.status], ehOs: ehOs(o.status), versao: o.versao,
      cliente: o.cliente, atendente: o.atendente, prazo: o.prazo, validadeDias: o.validadeDias, pagamento: o.pagamento,
      observacoes: o.observacoes, anexo: o.anexo, itens,
      resumo: {
        subtotal: formatarReais(r.subtotal), desconto: r.desconto > 0 ? formatarReais(r.desconto) : null,
        minimo: r.minimoAplicado ? formatarReais(r.ajusteMinimo) : null, total: formatarReais(r.total), totalCentavos: r.total,
        entrada: formatarReais(r.entrada), entradaPct: o.entradaPct, restante: formatarReais(r.restante),
        lucro: formatarReais(r.lucro), lucroPct: r.total > 0 ? Math.round((r.lucro / r.total) * 100) : null,
      },
      transicoes: STATUS.filter((s) => podeMudarStatus(o.status, s)).map((s) => ({ para: s, rotulo: ROTULO_STATUS[s] })),
      whatsapp: linkWhatsapp(o.cliente.telefone, mensagemWhatsapp(cfg.mensagemWhatsapp, o, r.total)),
      temFicha: temCamiseta(o.itens) || repo.lerFicha(o.id as number) !== null,
    }
  }

  if (caminho === '/api/app/clientes') return repo.listarClientes(u.searchParams.get('q') ?? '')

  // montar orçamento: modelo novo (ou o existente), equipe e formas de pagamento
  if (caminho === '/api/app/novo' || (m = /^\/api\/app\/editar\/(\d+)$/.exec(caminho))) {
    const o = m ? repo.lerOrcamento(Number(m[1])) : orcamentoVazio(cfg, '', hoje)
    return {
      orcamento: o, equipe: repo.listarEquipe().filter((e) => e.ativo).map((e) => e.nome), formas: cfg.formasPagamento,
      prazoEditado: m ? o.prazo.trim() !== '' : false, entradaEditada: !!m,
    }
  }

  if (caminho === '/api/app/catalogo') {
    const cad = repo.carregarCadastro()
    const produtos = [...cad.produtos.values()].filter((p) => p.ativo)
    const cats = repo.listarCategorias().filter((c) => c.ativo && produtos.some((p) => p.categoria === c.nome))
    return {
      categorias: cats.map((c) => ({ nome: c.nome, icone: c.icone })),
      produtos: produtos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((p) => ({ id: p.id, nome: p.nome, categoria: p.categoria, favorito: p.favorito })),
    }
  }

  if ((m = /^\/api\/app\/produto\/(\d+)$/.exec(caminho))) {
    const cad = repo.carregarCadastro()
    const p = cad.produtos.get(Number(m[1]))
    if (!p) throw new Error('Produto não encontrado')
    const comp = p.componentes.find((c) => c.regra.tipo === 'lote')
    const lotes = comp ? cad.materiais.get(comp.materialId)?.lotes ?? [] : []
    const barra = p.componentes.some((c) => (c.regra.tipo === 'perimetro' || c.regra.tipo === 'estrutura') && cad.materiais.get(c.materialId)?.tipo === 'barra')
    return {
      id: p.id, nome: p.nome, categoria: p.categoria, pedeMedida: p.pedeMedida, temInstalacao: p.temInstalacao, maoDeObraPct: num(p.maoDeObraPct),
      ehLote: !!comp, lotes: lotes.map((l) => ({ qtd: l.quantidade, texto: num(l.quantidade) + ' un. · ' + formatarReais(l.custo) })),
      acabamentos: p.acabamentos.map((id) => cad.acabamentos.get(id)).filter((a) => a && a.ativo).map((a) => ({
        // pedeQtd: igual ao PC, só unidade e metro por lado aceitam quantidade (vazio = sugerido)
        id: a!.id, nome: a!.nome, porLado: a!.cobranca === 'metro_largura', pedeQtd: a!.cobranca === 'metro_largura' || a!.cobranca === 'unidade',
      })),
      barra, entrada: entradaInicial(p),
    }
  }

  if (caminho === '/api/app/relatorio') return relatorioMes(repo, u.searchParams.get('mes') ?? hoje.slice(0, 7), hoje)

  if ((m = /^\/api\/app\/cliente\/(\d+)$/.exec(caminho))) {
    const id = Number(m[1])
    const lista = repo.orcamentosDoCliente(id)
    const n = numerosCliente(lista)
    const c = repo.lerCliente(id)
    return {
      cliente: c, whatsapp: linkWhatsapp(c.telefone, ''),
      numeros: { ...n, orcadoTexto: formatarReais(n.orcado), aprovadoTexto: formatarReais(n.aprovado) },
      orcamentos: lista.map((o) => item(o, hoje, cfg)),
    }
  }
  return rotaConsulta(repo, caminho)
}
