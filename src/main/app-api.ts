import { formatarReais } from '@shared/dinheiro'
import {
  dataAprovacao, diasEntre, diasParado, ehOs, estaParado, estaVencido, hojeLocal, linkWhatsapp, mensagemRetorno, mensagemWhatsapp,
  numerosCliente, numerosInicio, podeMudarStatus, resumir, ROTULO_STATUS,
} from '@shared/orcamento'
import type { ConfigOrcamento, ItemListaOrcamento, StatusOrcamento } from '@shared/orcamento'
import { temCamiseta } from '@shared/ficha'
import type { Repositorio } from './db/repositorio'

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
  return undefined
}
