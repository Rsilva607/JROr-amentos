import { mkdtempSync, rmSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { VERSAO_ATUAL, aplicarMigracao, migrar } from '../src/main/db/migracoes'
import { Repositorio } from '../src/main/db/repositorio'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { itemDoCalculo, orcamentoVazio } from '@shared/orcamento'
import type { Orcamento } from '@shared/orcamento'
import type { SeedJson } from '@shared/seed'

const json = JSON.parse(readFileSync(resolve(__dirname, '../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}

let dir: string
let arquivo: string
const abertos: Database.Database[] = []
const abrir = (): Database.Database => { const d = abrirBanco(arquivo, { criar: true }); abertos.push(d); return d }
let db: Database.Database
let repo: Repositorio
let repoB: Repositorio

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jr-st-'))
  arquivo = join(dir, 'teste.db')
  db = abrir()
  repo = new Repositorio(db)
  repoB = new Repositorio(abrir())
})
afterEach(() => {
  for (const d of abertos.splice(0)) { try { d.close() } catch { /* já fechado */ } }
  rmSync(dir, { recursive: true, force: true })
})

function novo(r: Repositorio, nome = 'Cliente Teste'): Orcamento {
  const cad = r.carregarCadastro()
  const p = [...cad.produtos.values()].find((x) => x.ativo && x.pedeMedida)
  if (!p) throw new Error('sem produto')
  const entrada: ItemEntrada = { ...vazio, produtoId: p.id, larguraCm: 100, alturaCm: 100 }
  const o = orcamentoVazio(r.lerConfigOrcamento(), 'Ana', '2026-10-27')
  return { ...o, cliente: { ...o.cliente, nome }, itens: [itemDoCalculo(entrada, calcularItem(entrada, cad), p)] }
}
const col = (id: number, c: string): string | null =>
  (db.prepare(`SELECT ${c} AS v FROM orcamento WHERE id = ?`).get(id) as { v: string | null }).v

describe('status', () => {
  test('aprovar → producao com aprovado_em; entregue com entregue_em; versao sobe', () => {
    const { id, versao } = repo.salvarOrcamento(novo(repo))
    const a = repo.mudarStatus(id, 'producao', versao)
    expect(a.versao).toBe(versao + 1)
    expect(col(id, 'aprovado_em')).not.toBeNull()
    expect(repo.lerOrcamento(id).status).toBe('producao')
    const e = repo.mudarStatus(id, 'entregue', a.versao)
    expect(e.versao).toBe(a.versao + 1)
    expect(col(id, 'entregue_em')).not.toBeNull()
    const item = repo.listarOrcamentos()[0]
    expect(item.aprovadoEm).not.toBeNull()
    expect(item.entregueEm).not.toBeNull()
  })

  test('voltar a aguardando limpa aprovado_em; cancelar grava cancelado_em e reabrir limpa', () => {
    const { id, versao } = repo.salvarOrcamento(novo(repo))
    const a = repo.mudarStatus(id, 'producao', versao)
    const b = repo.mudarStatus(id, 'aguardando', a.versao)
    expect(col(id, 'aprovado_em')).toBeNull()
    const c = repo.mudarStatus(id, 'cancelado', b.versao)
    expect(col(id, 'cancelado_em')).not.toBeNull()
    repo.mudarStatus(id, 'aguardando', c.versao)
    expect(col(id, 'cancelado_em')).toBeNull()
  })

  test('transição inválida é recusada com mensagem', () => {
    const { id, versao } = repo.salvarOrcamento(novo(repo))
    const a = repo.mudarStatus(id, 'producao', versao)
    const e = repo.mudarStatus(id, 'entregue', a.versao)
    expect(() => repo.mudarStatus(id, 'aguardando', e.versao)).toThrow(/Não é possível passar de Entregue para Aguardando/)
  })

  test('aprovar sem itens válidos é recusado', () => {
    const { id, versao } = repo.salvarOrcamento({ ...novo(repo), itens: [] })
    expect(() => repo.mudarStatus(id, 'producao', versao)).toThrow('Adicione pelo menos um item com preço antes de aprovar.')
    expect(repo.lerOrcamento(id).status).toBe('aguardando')
  })

  test('status mudado em outra conexão → mudarStatus e salvarOrcamento com versao velha dão conflito', () => {
    const { id, versao } = repo.salvarOrcamento(novo(repo))
    const velho = repoB.lerOrcamento(id)
    repo.mudarStatus(id, 'producao', versao)
    expect(() => repoB.mudarStatus(id, 'cancelado', versao)).toThrow(/alterado em outro computador/)
    expect(() => repoB.salvarOrcamento({ ...velho, observacoes: 'x' })).toThrow(/alterado em outro computador/)
    expect(repo.lerOrcamento(id).status).toBe('producao')
  })

  test('registrarEnvio grava a data e não muda a versao (o editor aberto continua salvando)', () => {
    const { id, versao } = repo.salvarOrcamento(novo(repo))
    const aberto = repo.lerOrcamento(id)
    repo.registrarEnvio(id)
    expect(col(id, 'ultimo_envio_em')).not.toBeNull()
    expect(repo.lerOrcamento(id).versao).toBe(versao)
    expect(repo.listarOrcamentos()[0].ultimoEnvio).not.toBeNull()
    expect(repo.salvarOrcamento({ ...aberto, observacoes: 'ok' }).versao).toBe(versao + 1)
  })
})

describe('clientes', () => {
  test('salvar orçamento antigo não volta o telefone do cliente atualizado num orçamento mais novo', () => {
    const o1 = novo(repo, 'Maria')
    o1.cliente.telefone = '(67) 1111-1111'
    const a = repo.salvarOrcamento(o1)
    const antigo = repo.lerOrcamento(a.id)
    const o2 = novo(repo, 'Maria')
    o2.cliente = { ...o2.cliente, id: a.clienteId, telefone: '(67) 2222-2222' }
    repo.salvarOrcamento(o2)
    expect(repo.lerCliente(a.clienteId as number).telefone).toBe('(67) 2222-2222')
    repo.salvarOrcamento({ ...antigo, observacoes: 'só uma nota' })
    expect(repo.lerCliente(a.clienteId as number).telefone).toBe('(67) 2222-2222')
    // mudando o cliente naquele orçamento, o cadastro é atualizado
    const atual = repo.lerOrcamento(a.id)
    repo.salvarOrcamento({ ...atual, cliente: { ...atual.cliente, telefone: '(67) 3333-3333' } })
    expect(repo.lerCliente(a.clienteId as number).telefone).toBe('(67) 3333-3333')
  })

  test('duplicar orçamento antigo não sobrescreve o cadastro e a cópia leva o telefone atual', () => {
    const o1 = novo(repo, 'Maria')
    o1.cliente.telefone = '(67) 1111-1111'
    const a = repo.salvarOrcamento(o1)
    const o2 = novo(repo, 'Maria')
    o2.cliente = { ...o2.cliente, id: a.clienteId, telefone: '(67) 2222-2222' }
    repo.salvarOrcamento(o2)
    const copia = repo.duplicarOrcamento(a.id)
    expect(repo.lerCliente(a.clienteId as number).telefone).toBe('(67) 2222-2222')
    expect(repo.lerOrcamento(copia).cliente.telefone).toBe('(67) 2222-2222')
  })

  test('salvarOrcamento devolve clienteId', () => {
    const r = repo.salvarOrcamento(novo(repo, 'João'))
    expect(r.clienteId).toBe(repo.buscarClientes('joao')[0].id)
    expect(repo.salvarOrcamento(novo(repo, '  ')).clienteId).toBeNull()
  })

  test('clienteSemelhante acha "Érika Vilhalva" por "erika  vilhalva" e ignora o próprio id', () => {
    const { clienteId } = repo.salvarOrcamento(novo(repo, 'Érika Vilhalva'))
    expect(repo.clienteSemelhante('erika  vilhalva', null)?.id).toBe(clienteId)
    expect(repo.clienteSemelhante('erika  vilhalva', clienteId)).toBeNull()
    expect(repo.clienteSemelhante('   ', null)).toBeNull()
    expect(repo.clienteSemelhante('erika', null)).toBeNull()
  })

  test('listarClientes com contagem e orcamentosDoCliente em ordem', () => {
    const z = repo.salvarOrcamento(novo(repo, 'Zélia'))
    const a1 = repo.salvarOrcamento(novo(repo, 'Álvaro'))
    const o2 = novo(repo, 'Álvaro'); o2.cliente.id = a1.clienteId
    const a2 = repo.salvarOrcamento(o2)
    const l = repo.listarClientes('')
    expect(l.map((c) => [c.nome, c.orcamentos])).toEqual([['Álvaro', 2], ['Zélia', 1]])
    expect(repo.listarClientes('alvaro')).toHaveLength(1)
    expect(repo.lerCliente(z.clienteId as number).nome).toBe('Zélia')
    expect(repo.orcamentosDoCliente(a1.clienteId as number).map((x) => x.id)).toEqual([a2.id, a1.id])
  })

  test('resumoItens junta o 1º item com " + N itens"', () => {
    const o = novo(repo)
    const { id } = repo.salvarOrcamento({ ...o, itens: [o.itens[0], { ...o.itens[0], chave: 'b' }, { ...o.itens[0], chave: 'c' }] })
    expect(repo.listarOrcamentos().find((x) => x.id === id)?.resumoItens).toBe(`${o.itens[0].descricao} + 2 itens`)
  })
})

describe('configOrcamento', () => {
  test('banco com configOrcamento antigo ganha diasParado e mensagemRetorno sem perder proximaOs', () => {
    const { diasParado: _d, mensagemRetorno: _m, ...antiga } = repo.lerConfigOrcamento()
    db.prepare("UPDATE config SET valor = ? WHERE chave = 'configOrcamento'").run(JSON.stringify({ ...antiga, proximaOs: 1234 }))
    const db2 = abrir()
    const c = new Repositorio(db2).lerConfigOrcamento()
    expect(c.proximaOs).toBe(1234)
    expect(c.diasParado).toBe(json.configOrcamento.diasParado)
    expect(c.mensagemRetorno).toBe(json.configOrcamento.mensagemRetorno)
    const cru = JSON.parse((db2.prepare("SELECT valor FROM config WHERE chave = 'configOrcamento'").get() as { valor: string }).valor)
    expect(cru.diasParado).toBe(json.configOrcamento.diasParado)
  })
})

describe('migração v3→v4 com dados existentes', () => {
  test('orçamento e cliente de um banco v3 sobrevivem com datas nulas', () => {
    const antigo = new Database(join(dir, 'antigo.db'))
    abertos.push(antigo)
    for (let v = 0; v < 3; v++) aplicarMigracao(antigo, v)
    expect(antigo.pragma('user_version', { simple: true })).toBe(3)

    antigo.prepare("INSERT INTO config (chave, valor) VALUES ('configOrcamento', ?)").run(JSON.stringify(json.configOrcamento))
    antigo.prepare("INSERT INTO cliente (id, nome, telefone, atualizado_em) VALUES (1, 'Maria Souza', '11999990000', '2026-10-01')").run()
    const cliente = { nome: 'Maria Souza', documento: '', telefone: '11999990000', rua: '', numero: '', bairro: '', cidade: '' }
    const dados = { itens: [{ descricao: 'Banner 100x100' }], validadeDias: 15 }
    antigo.prepare(
      `INSERT INTO orcamento (id, os, data, cliente_id, cliente_json, atendente, status, dados_json, total, versao, criado_em, atualizado_em)
       VALUES (1, 950, '2026-10-01', 1, ?, 'Ana', 'enviado', ?, 12345, 1, '2026-10-01', '2026-10-01')`,
    ).run(JSON.stringify(cliente), JSON.stringify(dados))

    migrar(antigo)

    expect(antigo.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
    const l = antigo.prepare('SELECT * FROM orcamento WHERE id = 1').get() as Record<string, unknown>
    expect(l).toMatchObject({ os: 950, total: 12345, status: 'enviado', cliente_id: 1 })
    for (const c of ['ultimo_envio_em', 'aprovado_em', 'entregue_em', 'cancelado_em']) expect(l[c]).toBeNull()

    const lista = new Repositorio(antigo).listarOrcamentos()
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({
      id: 1, os: 950, clienteId: 1, clienteNome: 'Maria Souza', status: 'enviado', total: 12345,
      resumoItens: 'Banner 100x100', validadeDias: 15, ultimoEnvio: null, aprovadoEm: null, entregueEm: null,
    })
  })
})

describe('migração v4→v5 com materiais existentes', () => {
  test('material de um banco v4 continua igual e ganha "comprado de X em X cm" vazio', () => {
    const antigo = new Database(join(dir, 'v4.db'))
    abertos.push(antigo)
    for (let v = 0; v < 4; v++) aplicarMigracao(antigo, v)
    antigo.prepare(
      `INSERT INTO material (id, nome, categoria, tipo, largura_cm, altura_cm, perda_pct, lotes_json, ativo, estimado)
       VALUES (1, 'Vinil jateado', 'Adesivos', 'bobina', 122, NULL, 10, '[]', 1, 0)`,
    ).run()
    migrar(antigo)
    expect(antigo.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
    const m = new Repositorio(antigo).listarMateriais().find((x) => x.id === 1)
    expect(m).toMatchObject({ nome: 'Vinil jateado', tipo: 'bobina', larguraCm: 122, perdaPct: 10, compraCadaCm: null })
  })
})
