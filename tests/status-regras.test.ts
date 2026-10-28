import { describe, expect, test } from 'vitest'
import {
  diasEntre, diasParado, estaParado, estaVencido, mensagemRetorno, numerosCliente, numerosInicio, passouDaValidade, podeMudarStatus, ROTULO_STATUS,
} from '@shared/orcamento'
import type { ConfigOrcamento, ItemListaOrcamento } from '@shared/orcamento'

const l: ItemListaOrcamento = {
  id: 1, os: 900, data: '2026-10-14', clienteId: 1, clienteNome: 'Fulano', telefone: '', atendente: 'Ana',
  status: 'aguardando', total: 10000, resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30,
}
const MODELO = 'Olá, {cliente}! Tudo bem? Passando para saber se ficou alguma dúvida sobre o orçamento nº {os}, no valor de {total}. Posso ajudar a fechar o pedido?'
const cfg: ConfigOrcamento = {
  proximaOs: 1, validadeDias: 30, formasPagamento: [], modeloPrazo: '', mensagemWhatsapp: '', diasParado: 3, mensagemRetorno: MODELO,
}
const mk = (p: Partial<ItemListaOrcamento>): ItemListaOrcamento => ({ ...l, ...p })

describe('status', () => {
  test('transições', () => {
    expect(podeMudarStatus('aguardando', 'producao')).toBe(true)
    expect(podeMudarStatus('aguardando', 'entregue')).toBe(false)
    expect(podeMudarStatus('producao', 'aguardando')).toBe(true)
    expect(podeMudarStatus('entregue', 'aguardando')).toBe(false)
    expect(podeMudarStatus('cancelado', 'entregue')).toBe(false)
    expect(podeMudarStatus('cancelado', 'aguardando')).toBe(true)
  })
  test('rótulos', () => {
    expect(ROTULO_STATUS.producao).toBe('Em produção')
  })
})

describe('dias', () => {
  test('diasEntre', () => {
    expect(diasEntre('2026-12-30', '2027-01-02')).toBe(3)
    expect(diasEntre(new Date(2026, 9, 31, 23, 30).toISOString(), '2026-11-01')).toBe(1) // 23:30 local, independente do fuso da máquina
  })
  test('diasParado', () => {
    expect(diasParado(mk({ data: '2026-10-14' }), '2026-10-27')).toBe(13)
    expect(diasParado(mk({ data: '2026-10-01', ultimoEnvio: '2026-10-24T10:00:00' }), '2026-10-27')).toBe(3)
    expect(diasParado(mk({ status: 'producao' }), '2026-10-27')).toBeNull()
  })
  test('estaParado', () => {
    const c = { ...cfg, diasParado: 3 }
    expect(estaParado(mk({ ultimoEnvio: '2026-10-24T10:00:00' }), '2026-10-27', c)).toBe(false)
    expect(estaParado(mk({ ultimoEnvio: '2026-10-23T10:00:00' }), '2026-10-27', c)).toBe(true)
    expect(estaParado(mk({ status: 'producao', data: '2026-01-01' }), '2026-10-27', cfg)).toBe(false)
  })
  test('passouDaValidade ignora o status', () => {
    const o = { data: '2026-09-20', validadeDias: 30 }
    expect(passouDaValidade(o, '2026-10-21')).toBe(true)
    expect(passouDaValidade(o, '2026-10-20')).toBe(false)
  })

  test('estaVencido', () => {
    expect(estaVencido({ data: '2026-09-20', validadeDias: 30, status: 'aguardando' }, '2026-10-21')).toBe(true)
    expect(estaVencido({ data: '2026-09-20', validadeDias: 30, status: 'aguardando' }, '2026-10-20')).toBe(false)
    expect(estaVencido({ data: '2026-09-20', validadeDias: 30, status: 'entregue' }, '2026-12-01')).toBe(false)
  })
})

test('mensagemRetorno', () => {
  expect(mensagemRetorno('OS {os}', mk({ os: 7 }))).toBe('OS 007')
  expect(mensagemRetorno(MODELO, mk({ os: 971, clienteNome: 'Erika Vilhalva', total: 13000 })))
    .toBe('Olá, Erika! Tudo bem? Passando para saber se ficou alguma dúvida sobre o orçamento nº 971, no valor de R$ 130,00. Posso ajudar a fechar o pedido?')
  expect(mensagemRetorno('Olá, {cliente}!', mk({ clienteNome: '' }))).toBe('Olá, tudo bem!')
})

const listaExemplo: ItemListaOrcamento[] = [
  mk({ id: 1, status: 'aguardando', data: '2026-10-20', total: 10000 }),                                   // parado
  mk({ id: 2, status: 'aguardando', data: '2026-10-26', total: 20000 }),
  mk({ id: 3, status: 'aguardando', data: '2026-10-01', ultimoEnvio: '2026-10-25T09:00:00', total: 5000 }),
  mk({ id: 4, status: 'producao', data: '2026-10-05', aprovadoEm: '2026-10-10T10:00:00', total: 30000 }),
  mk({ id: 5, status: 'entregue', data: '2026-10-02', aprovadoEm: '2026-10-03T10:00:00', total: 40000 }),
  mk({ id: 6, status: 'entregue', data: '2026-09-15', aprovadoEm: '2026-09-20T10:00:00', total: 20000 }),  // mês anterior
  mk({ id: 7, status: 'cancelado', data: '2026-10-10', total: 99000 }),
]
const listaErika: ItemListaOrcamento[] = [
  mk({ id: 1, status: 'aguardando', total: 39000 }),
  mk({ id: 2, status: 'producao', total: 30000, aprovadoEm: '2026-10-19T14:00:00' }),
  mk({ id: 3, status: 'entregue', total: 40000, aprovadoEm: '2026-10-05T14:00:00' }),
  mk({ id: 4, status: 'entregue', total: 20000, aprovadoEm: '2026-09-01T14:00:00' }),
  mk({ id: 5, status: 'cancelado', total: 50000 }),
]

test('numerosInicio', () => {
  expect(numerosInicio(listaExemplo, '2026-10-27', cfg)).toEqual({
    aguardando: 3, valorAguardando: 35000, parados: 1, valorParados: 10000, producao: 1, aprovadosMes: 2, taxaFechamentoMes: 40,
  })
  expect(numerosInicio([], '2026-10-27', cfg).taxaFechamentoMes).toBe(0)
})

test('numerosCliente', () => {
  expect(numerosCliente(listaErika)).toEqual({ orcado: 129000, aprovado: 90000, fechados: 3, total: 4, ultimoPedido: '2026-10-19' })
  expect(numerosCliente([]).ultimoPedido).toBeNull()
})

test('pedido cancelado com aprovado_em não conta como aprovado nem como último pedido', () => {
  const canc = mk({ id: 8, status: 'cancelado', data: '2026-10-10', total: 1000, aprovadoEm: '2026-10-25T10:00:00' })
  expect(numerosInicio([...listaExemplo, canc], '2026-10-27', cfg).aprovadosMes).toBe(2)
  expect(numerosCliente([...listaErika, canc]).ultimoPedido).toBe('2026-10-19')
})

test('numerosInicio conta aprovados no mês pela dataAprovacao (pedido sem aprovado_em)', () => {
  const semData = mk({ id: 9, status: 'producao', data: '2026-09-20', total: 1000, aprovadoEm: null, entregueEm: null })
  const viaEntrega = mk({ id: 10, status: 'entregue', data: '2026-09-20', total: 1000, aprovadoEm: null, entregueEm: '2026-10-22T10:00:00' })
  const viaData = mk({ id: 11, status: 'producao', data: '2026-10-03', total: 1000, aprovadoEm: null })
  const base = numerosInicio(listaExemplo, '2026-10-27', cfg).aprovadosMes
  expect(numerosInicio([...listaExemplo, semData], '2026-10-27', cfg).aprovadosMes).toBe(base)
  expect(numerosInicio([...listaExemplo, viaEntrega, viaData], '2026-10-27', cfg).aprovadosMes).toBe(base + 2)
})
