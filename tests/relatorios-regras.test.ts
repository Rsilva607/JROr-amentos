import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, test } from 'vitest'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { seedParaCadastro } from '@shared/seed'
import type { SeedJson } from '@shared/seed'
import { itemDoCalculo, orcamentoVazio, resumir } from '@shared/orcamento'
import type { ItemOrcamento, Orcamento, StatusOrcamento } from '@shared/orcamento'
import {
  csvRelatorio, dataAprovacao, mesesAte, montarCaixa, montarRelatorio, noPeriodo, periodoDoMes, rotuloPeriodo,
} from '@shared/relatorios'
import type { DadosRelatorio, OrcadoRelatorio, PedidoRelatorio } from '@shared/relatorios'

const json = JSON.parse(readFileSync(resolve(__dirname, '../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(json)
const cfgOrc = json.configOrcamento
const produtos = [...cad.produtos.values()]
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
function item(nome: string, e: Partial<ItemEntrada>): ItemOrcamento {
  const p = produtos.find((x) => x.nome === nome)
  if (!p) throw new Error(nome)
  const entrada = { ...vazio, produtoId: p.id, ...e }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), p)
}
function livre(valor: number): ItemOrcamento {
  const entrada = { ...vazio, descricaoLivre: 'Serviço avulso', precoManual: valor }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), null)
}
const banner = () => item('Banner', {
  larguraCm: 200, alturaCm: 100, acabamentos: [{ acabamentoId: 1, quantidade: null }, { acabamentoId: 4, quantidade: null }], instalacao: 3000, arte: 2000,
})
const camisetas = () => item('Camiseta sublimação manga curta', { quantidade: 38 })
const cartoes = () => item('Cartão 4x0', { quantidade: 1000, loteQtd: 1000 })

function pedido(p: Partial<Orcamento>, itens: ItemOrcamento[], cats: (string | null)[], extra: Partial<PedidoRelatorio> = {}): PedidoRelatorio {
  const orcamento: Orcamento = { ...orcamentoVazio(cfgOrc, 'Josevaldo', '2026-10-05'), id: 1, os: 901, status: 'producao', itens, ...p }
  return { orcamento, aprovadoEm: '2026-10-10T14:00:00', entregueEm: null, categoriaDoItem: cats, ...extra }
}
const cliente = (nome: string) => ({ id: null, nome, documento: '', telefone: '67 99999-0000', rua: '', numero: '', bairro: '', cidade: '' })
const dados = (aprovados: PedidoRelatorio[], orcados: OrcadoRelatorio[] = [], extra: Partial<DadosRelatorio> = {}): DadosRelatorio => ({
  periodo: periodoDoMes(2026, 10), aprovados, orcados, fornecedorDoMaterial: {}, config: cad.config, ...extra,
})
const orc = (atendente: string, data: string, total: number, status: StatusOrcamento = 'aguardando'): OrcadoRelatorio => ({ atendente, data, total, status })

const pedidos = (): PedidoRelatorio[] => [
  pedido({ id: 1, os: 901, cliente: cliente('Erika') }, [banner(), camisetas()], ['Banners', 'Têxtil/Camisetas']),
  pedido({ id: 2, os: 902, cliente: cliente('Bruno'), desconto: { tipo: 'pct', valor: 10 } }, [cartoes(), livre(12345)], ['Cartões', null],
    { aprovadoEm: '2026-10-12T09:00:00' }),
  pedido({ id: 3, os: 903, cliente: cliente('Carla'), status: 'entregue' }, [livre(1000)], [null],
    { aprovadoEm: '2026-10-15T09:00:00', entregueEm: '2026-10-20T09:00:00' }),
]

describe('relatórios: regras', () => {
  test('identidade: faturamento = material + instalação e arte + lucro, por pedido e no total', () => {
    const r = montarRelatorio(dados(pedidos()))
    expect(r.pedidos).toHaveLength(3)
    for (const p of r.pedidos) expect(p.total).toBe(p.material + p.instalacaoArte + p.lucro)
    expect(r.faturamento).toBe(r.material + r.instalacaoArte + r.lucro)
    expect(r.faturamento).toBe(r.pedidos.reduce((s, p) => s + p.total, 0))
    expect(r.instalacaoArte).toBe(5000)
    expect(r.material).toBeGreaterThan(0)
  })

  test('mão de obra em R$ do item vai para o lucro, não para instalação e arte', () => {
    const semMo = montarRelatorio(dados([pedido({ cliente: cliente('Erika') }, [banner()], ['Banners'])])).pedidos[0]
    const b = item('Banner', { ...banner().entrada, maoDeObraValor: 4000 })
    const comMo = montarRelatorio(dados([pedido({ cliente: cliente('Erika') }, [b], ['Banners'])])).pedidos[0]
    expect(comMo.instalacaoArte).toBe(5000)
    expect(comMo.material).toBe(semMo.material)
    expect(comMo.lucro - semMo.lucro).toBe(comMo.total - semMo.total)
    expect(comMo.total).toBe(comMo.material + comMo.instalacaoArte + comMo.lucro)
  })

  test('pedido com desconto e com ajuste de mínimo fecha a identidade e usa o valorMinimo congelado', () => {
    const peq = pedido({ id: 4, valorMinimo: 20000, cliente: cliente('Dani') }, [livre(1000)], [null])
    const antigo = pedido({ id: 5, cliente: cliente('Edu') }, [livre(1000)], [null])
    const comDesc = pedidos()[1]
    const r = montarRelatorio(dados([peq, antigo, comDesc]))
    const [a, b, c] = r.pedidos
    expect(a.total).toBe(20000)
    expect(a.lucro).toBe(20000)
    expect(b.total).toBe(5000)
    expect(c.total).toBe(resumir(comDesc.orcamento, cad.config).total)
    for (const p of r.pedidos) expect(p.total).toBe(p.material + p.instalacaoArte + p.lucro)
    expect(r.faturamento).toBe(r.material + r.instalacaoArte + r.lucro)
  })

  test('soma por fornecedor = material, com linha "Acabamentos" e "Sem fornecedor"', () => {
    const ps = pedidos()
    const materiais = new Set(
      ps.flatMap((p) => p.orcamento.itens.flatMap((i) => i.calculado.linhas.map((l) => l.materialId))).filter((m): m is number => m !== null),
    )
    const [primeiro, ...resto] = [...materiais]
    expect(resto.length).toBeGreaterThan(0)
    const r = montarRelatorio(dados(ps, [], { fornecedorDoMaterial: { [primeiro]: 'Gráfica Alfa' } }))
    const nomes = r.porFornecedor.map((f) => f.nome)
    expect(nomes).toContain('Acabamentos')
    expect(nomes).toContain('Sem fornecedor')
    expect(nomes).toContain('Gráfica Alfa')
    expect(r.porFornecedor.reduce((s, f) => s + f.valor, 0)).toBe(r.material)
    const valores = r.porFornecedor.map((f) => f.valor)
    expect(valores).toEqual([...valores].sort((x, y) => y - x))
  })

  test('diferença de arredondamento do item vai para a maior linha com fornecedor', () => {
    const it = banner()
    const linhas = it.calculado.linhas.map((l) => (l.materialId !== null ? { ...l, custo: l.custo + 0.4 } : l))
    const falso: ItemOrcamento = { ...it, calculado: { ...it.calculado, linhas } }
    const r = montarRelatorio(dados([pedido({ cliente: cliente('X') }, [falso], ['Banners'])]))
    expect(r.porFornecedor.reduce((s, f) => s + f.valor, 0)).toBe(r.material)
    expect(r.porFornecedor.map((f) => f.nome)).toContain('Sem fornecedor')
  })

  test('cancelado e aguardando não contam; aprovado fora do período não conta', () => {
    const canc = pedido({ id: 6, status: 'cancelado', cliente: cliente('Z') }, [camisetas()], ['Têxtil/Camisetas'])
    const aguard = pedido({ id: 7, status: 'aguardando', cliente: cliente('Z') }, [camisetas()], ['Têxtil/Camisetas'])
    const fora = pedido({ id: 8, cliente: cliente('Z') }, [camisetas()], ['Têxtil/Camisetas'], { aprovadoEm: '2026-09-30T10:00:00' })
    const r = montarRelatorio(dados([...pedidos(), canc, aguard, fora]))
    expect(r.aprovados).toBe(3)
    expect(r.pedidos.map((p) => p.id)).toEqual([1, 2, 3])
  })

  test('dataAprovacao: aprovado_em › entregue_em › data', () => {
    expect(dataAprovacao({ aprovadoEm: '2026-10-10T14:00:00', entregueEm: '2026-10-20T09:00:00', data: '2026-10-01' })).toBe('2026-10-10')
    expect(dataAprovacao({ aprovadoEm: null, entregueEm: '2026-10-20T09:00:00', data: '2026-10-01' })).toBe('2026-10-20')
    expect(dataAprovacao({ aprovadoEm: null, entregueEm: null, data: '2026-10-01' })).toBe('2026-10-01')
  })

  test('aprovado_em 2026-10-31T23:30 local conta em outubro; 2026-11-01T00:10 local conta em novembro', () => {
    const a = pedido({ id: 1, cliente: cliente('A') }, [camisetas()], ['Têxtil/Camisetas'], { aprovadoEm: '2026-10-31T23:30:00' })
    const b = pedido({ id: 2, cliente: cliente('B') }, [camisetas()], ['Têxtil/Camisetas'], { aprovadoEm: '2026-11-01T00:10:00' })
    expect(montarRelatorio(dados([a, b])).pedidos.map((p) => p.id)).toEqual([1])
    expect(montarRelatorio(dados([a, b], [], { periodo: periodoDoMes(2026, 11) })).pedidos.map((p) => p.id)).toEqual([2])
    expect(noPeriodo('2026-10-31', periodoDoMes(2026, 10))).toBe(true)
    expect(noPeriodo('2026-11-01', periodoDoMes(2026, 10))).toBe(false)
  })

  test('taxa de fechamento pode passar de 100', () => {
    const r = montarRelatorio(dados(pedidos(), [orc('Josevaldo', '2026-10-02', 10000), orc('Josevaldo', '2026-10-03', 10000, 'cancelado')]))
    expect(r.orcados).toBe(1)
    expect(r.orcadoValor).toBe(10000)
    expect(r.taxaFechamento).toBe(300)
    expect(montarRelatorio(dados([])).taxaFechamento).toBe(0)
    expect(montarRelatorio(dados(pedidos(), [orc('A', '2026-09-30', 1), orc('A', '2026-10-01', 1), orc('A', '2026-10-02', 1)])).orcados).toBe(2)
  })

  test('serviços por categoria (pedidos distintos), "Preço livre" para item sem produto', () => {
    const dois = pedido({ id: 9, cliente: cliente('Fabio') }, [camisetas(), camisetas()], ['Têxtil/Camisetas', 'Têxtil/Camisetas'])
    const r = montarRelatorio(dados([...pedidos(), dois]))
    const cam = r.servicos.find((s) => s.categoria === 'Têxtil/Camisetas')
    expect(cam?.pedidos).toBe(2)
    expect(cam?.valor).toBe(3 * (camisetas().calculado.total as number))
    expect(r.servicos.find((s) => s.categoria === 'Preço livre')).toEqual({ categoria: 'Preço livre', pedidos: 2, valor: 13345 })
    const v = r.servicos.map((s) => s.valor)
    expect(v).toEqual([...v].sort((x, y) => y - x))
  })

  test('clientes: top 5 por valor; atendentes com orçados, aprovados e taxa', () => {
    const ps = ['A', 'B', 'C', 'D', 'E', 'F'].map((n, i) =>
      pedido({ id: i + 1, cliente: cliente(n), atendente: i < 4 ? 'Ana' : 'Beto' }, [livre(10000 * (i + 1))], [null]))
    ps.push(pedido({ id: 10, cliente: cliente('A'), atendente: 'Ana' }, [livre(6000)], [null]))
    const r = montarRelatorio(dados(ps, [
      orc('Ana', '2026-10-02', 1), orc('Ana', '2026-10-03', 1), orc('Beto', '2026-10-03', 1), orc('Cris', '2026-10-04', 1),
    ]))
    expect(r.clientes.map((c) => c.nome)).toEqual(['F', 'E', 'D', 'C', 'B'])
    expect(r.clientes[0]).toEqual({ nome: 'F', pedidos: 1, valor: 60000 })
    expect(r.atendentes.find((a) => a.nome === 'Ana')).toEqual({ nome: 'Ana', orcados: 2, aprovados: 5, taxa: 250, valor: 10000 + 20000 + 30000 + 40000 + 6000 })
    expect(r.atendentes.find((a) => a.nome === 'Cris')).toEqual({ nome: 'Cris', orcados: 1, aprovados: 0, taxa: 0, valor: 0 })
  })

  test('linhas dos pedidos: dados do cliente, resumo e ordem de aprovação', () => {
    const r = montarRelatorio(dados(pedidos().reverse()))
    expect(r.pedidos.map((p) => p.os)).toEqual([901, 902, 903])
    expect(r.pedidos[0]).toMatchObject({ id: 1, aprovado: '2026-10-10', clienteNome: 'Erika', telefone: '67 99999-0000', atendente: 'Josevaldo', status: 'producao' })
    expect(r.pedidos[0].resumoItens).toContain(', ')
    expect(r.pedidos[2].status).toBe('entregue')
  })

  test('csv: a OS sai com três dígitos', () => {
    const p = pedido({ id: 1, os: 7, cliente: cliente('Ana') }, [livre(1000)], [null])
    const csv = csvRelatorio(montarRelatorio(dados([p], [orc('Ana', '2026-10-02', 5000)])))
    expect(csv).toContain('\r\n007;')
  })

  test('csv: BOM, separador ;, "1.234,56" vira "1234,56", campo com ; ou aspas vai entre aspas', () => {
    const p = pedido({ id: 1, cliente: cliente('Silva; "Filhos"') }, [livre(123456)], [null])
    const csv = csvRelatorio(montarRelatorio(dados([p], [orc('Ana', '2026-10-02', 5000)])))
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('1234,56')
    expect(csv).not.toContain('1.234,56')
    expect(csv).toContain('"Silva; ""Filhos"""')
    expect(csv).toContain('Outubro de 2026')
  })

  test('periodoDoMes(2026, 2) = 2026-02-01..2026-02-28; rotuloPeriodo', () => {
    expect(periodoDoMes(2026, 2)).toEqual({ de: '2026-02-01', ate: '2026-02-28' })
    expect(periodoDoMes(2028, 2).ate).toBe('2028-02-29')
    expect(periodoDoMes(2026, 12)).toEqual({ de: '2026-12-01', ate: '2026-12-31' })
    expect(rotuloPeriodo(periodoDoMes(2026, 10))).toBe('Outubro de 2026')
    expect(rotuloPeriodo({ de: '2026-10-01', ate: '2026-10-15' })).toBe('01/10/2026 a 15/10/2026')
  })

  test('mesesAte: os n meses terminando no mês do período, do mais antigo ao mais novo', () => {
    const seis = mesesAte(periodoDoMes(2026, 10), 6)
    expect(seis).toHaveLength(6)
    expect(seis[0]).toEqual({ de: '2026-05-01', ate: '2026-05-31' })
    expect(seis[5]).toEqual({ de: '2026-10-01', ate: '2026-10-31' })
    expect(seis.map((p) => p.de)).toEqual(['2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01'])
    expect(mesesAte(periodoDoMes(2026, 2), 3).map((p) => p.de)).toEqual(['2025-12-01', '2026-01-01', '2026-02-01'])
  })
})

describe('relatórios: terceirizado por fornecedor', () => {
  test('o terceirizado conta no fornecedor dele, separado do material comprado, e a identidade fecha', () => {
    const t = { fornecedorId: 99, fornecedorNome: 'Gráfica Sul', custo: 2500 }
    const comT = item('Banner', { larguraCm: 200, alturaCm: 100, terceirizado: t })
    const avulsoE: ItemEntrada = { ...vazio, descricaoLivre: 'Fachada', precoManual: 20000, terceirizado: { ...t, custo: 8000 } }
    const avulso = itemDoCalculo(avulsoE, calcularItem(avulsoE, cad), null)
    const matBanner = comT.calculado.linhas.find((l) => l.materialId !== null)!.materialId as number
    const r = montarRelatorio(dados([pedido({ cliente: cliente('X') }, [comT, avulso], ['Banners', null])], [], {
      fornecedorDoMaterial: { [matBanner]: 'Gráfica Sul' },
    }))
    const sul = r.porFornecedor.find((f) => f.nome === 'Gráfica Sul')!
    expect(sul.terceirizado).toBe(10500)
    expect(sul.material).toBeGreaterThan(0)
    expect(sul.valor).toBe(sul.material + sul.terceirizado)
    expect(r.porFornecedor.find((f) => f.nome === 'Acabamentos')).toBeUndefined()
    expect(r.porFornecedor.reduce((s, f) => s + f.valor, 0)).toBe(r.material)
    expect(r.material + r.instalacaoArte + r.lucro).toBe(r.faturamento)
    expect(r.material).toBe(comT.calculado.material + 8000)
  })
})

describe('caixa', () => {
  const OUT = periodoDoMes(2026, 10)
  const p = (id: number, valor: number, extra: Partial<PedidoRelatorio>, o: Partial<Orcamento> = {}): PedidoRelatorio =>
    pedido({ id, os: 900 + id, cliente: cliente(`C${id}`), entradaPct: 50, ...o }, [livre(valor)], [null], extra)
  const caixa = (ps: PedidoRelatorio[]) => montarCaixa({ periodo: OUT, pedidos: ps, config: cad.config })

  test('entrada no dia da aprovação e restante no dia da entrega, mesmo em meses diferentes', () => {
    const ps = [p(1, 10000, { aprovadoEm: '2026-09-28T10:00:00', entregueEm: '2026-10-05T10:00:00' }, { status: 'entregue' })]
    const c = caixa(ps)
    expect(c.movimentos).toEqual([{ dia: '2026-10-05', id: 1, os: 901, clienteNome: 'C1', tipo: 'restante', entradaPct: 50, valor: 5000 }])
    expect(c.recebido).toBe(5000)
    expect(c.entradas).toEqual({ valor: 0, pedidos: 0 }); expect(c.restantes).toEqual({ valor: 5000, pedidos: 1 })
    expect(c.historico.map((h) => h.periodo.de)).toEqual(['2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01'])
    expect(c.historico[4]).toMatchObject({ entradas: 5000, restantes: 0 })
    expect(c.historico[5]).toMatchObject({ entradas: 0, restantes: 5000 })
    expect(c.aReceber).toEqual([])
  })

  test('entrada 100% não gera restante nem fica a receber; cancelado fica fora', () => {
    const c = caixa([
      p(2, 8000, { aprovadoEm: '2026-10-10T10:00:00' }, { entradaPct: 100 }),
      p(3, 9000, { aprovadoEm: '2026-10-11T10:00:00' }, { status: 'cancelado' }),
    ])
    expect(c.movimentos.map((m) => [m.os, m.tipo, m.valor])).toEqual([[902, 'entrada', 8000]])
    expect(c.aReceber).toEqual([]); expect(c.recebido).toBe(8000)
  })

  test('fica para o mês que vem: aprovados até o fim do mês e não entregues até lá', () => {
    const c = caixa([
      p(4, 6000, { aprovadoEm: '2026-10-20T10:00:00' }),
      p(5, 8000, { aprovadoEm: '2026-10-25T10:00:00', entregueEm: '2026-11-02T10:00:00' }, { status: 'entregue' }),
      p(6, 7000, { aprovadoEm: '2026-11-03T10:00:00' }), // aprovado depois do fim: não entra
      p(7, 7000, { aprovadoEm: '2026-09-03T10:00:00' }), // aprovado antes, ainda em produção: entra
    ])
    expect(c.aReceber.map((a) => [a.os, a.aprovado, a.falta])).toEqual([[907, '2026-09-03', 3500], [904, '2026-10-20', 3000], [905, '2026-10-25', 4000]])
    expect(c.aReceberTotal).toBe(10500)
    expect(c.entradas).toEqual({ valor: 7000, pedidos: 2 })
    expect(c.movimentos.map((m) => m.dia)).toEqual(['2026-10-20', '2026-10-25'])
  })

  test('pedido antigo sem datas: entrada e restante no dia do orçamento', () => {
    const c = caixa([p(8, 6000, { aprovadoEm: null, entregueEm: null }, { status: 'entregue', data: '2026-10-03' })])
    expect(c.movimentos.map((m) => [m.dia, m.tipo, m.valor])).toEqual([['2026-10-03', 'entrada', 3000], ['2026-10-03', 'restante', 3000]])
    expect(c.recebido).toBe(6000); expect(c.aReceber).toEqual([])
  })
})
