import { mkdtempSync, rmSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { itemDoCalculo, orcamentoVazio, resumir } from '@shared/orcamento'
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
  dir = mkdtempSync(join(tmpdir(), 'jr-orc-'))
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
  const calc = calcularItem(entrada, cad)
  const o = orcamentoVazio(r.lerConfigOrcamento(), 'Ana', '2026-10-27')
  return { ...o, cliente: { ...o.cliente, nome }, itens: [itemDoCalculo(entrada, calc, p)] }
}

describe('orçamento no banco', () => {
  test('OS sequencial a partir de configOrcamento.proximaOs', () => {
    const a = repo.salvarOrcamento(novo(repo))
    const b = repo.salvarOrcamento(novo(repo))
    expect(a.os).toBe(json.configOrcamento.proximaOs)
    expect(b.os).toBe(json.configOrcamento.proximaOs + 1)
    expect(a.versao).toBe(1)
    expect(repo.lerConfigOrcamento().proximaOs).toBe(json.configOrcamento.proximaOs + 2)
  })

  test('duas conexões criando orçamentos alternados nunca repetem OS', () => {
    const os: number[] = []
    for (let i = 0; i < 10; i++) {
      os.push(repo.salvarOrcamento(novo(repo)).os)
      os.push(repoB.salvarOrcamento(novo(repoB)).os)
    }
    expect(new Set(os).size).toBe(20)
    const ord = [...os].sort((x, y) => x - y)
    ord.forEach((v, i) => expect(v).toBe(ord[0] + i))
  })

  test('conflito de versão', () => {
    const { id } = repo.salvarOrcamento(novo(repo))
    const a = repo.lerOrcamento(id), b = repoB.lerOrcamento(id)
    const r = repo.salvarOrcamento({ ...a, observacoes: 'A' })
    expect(r.versao).toBe(2)
    expect(() => repoB.salvarOrcamento({ ...b, observacoes: 'B' })).toThrow(/alterado em outro computador/)
    expect(repo.lerOrcamento(id).observacoes).toBe('A')
  })

  test('congelado: mudar custo da lona e desativar o produto não altera o orçamento lido', () => {
    const o = novo(repo)
    const { id } = repo.salvarOrcamento(o)
    const antes = repo.lerOrcamento(id)
    const lona = repo.listarMateriais().find((m) => /lona/i.test(m.nome)) ?? repo.listarMateriais()[0]
    repo.salvarMaterial({ ...lona, custoCompra: lona.custoCompra * 3 })
    repo.reajustarCategoria(lona.categoria, 50)
    repo.desativarProduto(o.itens[0].entrada.produtoId as number)
    const depois = repo.lerOrcamento(id)
    expect(depois.itens).toEqual(antes.itens)
    expect(depois.itens[0].calculado.total).toBe(o.itens[0].calculado.total)
  })

  test('cliente cadastrado na hora fica pesquisável sem acento', () => {
    const o = novo(repo, 'Érika Souza')
    o.cliente.telefone = '(67) 99812-4410'
    const { id } = repo.salvarOrcamento(o)
    const achou = repo.buscarClientes('erika')
    expect(achou).toHaveLength(1)
    expect(achou[0].nome).toBe('Érika Souza')
    expect(repo.buscarClientes('99812')).toHaveLength(1)
    expect(repo.lerOrcamento(id).cliente.id).toBe(achou[0].id)
    expect(repo.buscarClientes('')).toHaveLength(1)
    expect(repo.buscarClientes('zzz')).toHaveLength(0)
  })

  test('duplicar gera nova OS, data de hoje e status aguardando', () => {
    const o = { ...novo(repo), status: 'producao' as const }
    const { id, os } = repo.salvarOrcamento(o)
    const nid = repo.duplicarOrcamento(id)
    const d = repo.lerOrcamento(nid), orig = repo.lerOrcamento(id)
    const h = new Date()
    const hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`
    expect(nid).not.toBe(id)
    expect(d.os).toBe(os + 1)
    expect(d.data).toBe(hoje)
    expect(d.status).toBe('aguardando')
    expect(d.versao).toBe(1)
    expect(d.itens[0].chave).not.toBe(orig.itens[0].chave)
    expect(d.itens[0].calculado).toEqual(orig.itens[0].calculado)
    expect(d.itens[0].entrada).toEqual(orig.itens[0].entrada)
  })

  test('banco da Etapa 1 recebe configOrcamento do seed ao abrir', () => {
    db.prepare("DELETE FROM config WHERE chave = 'configOrcamento'").run()
    expect(() => repo.lerConfigOrcamento()).toThrow()
    abrir()
    expect(repo.lerConfigOrcamento()).toEqual(json.configOrcamento)
  })

  test('listarOrcamentos traz total e nome do cliente, mais recente primeiro', () => {
    const a = repo.salvarOrcamento(novo(repo, 'Primeiro'))
    const b = repo.salvarOrcamento(novo(repo, 'Segundo'))
    const l = repo.listarOrcamentos()
    expect(l.map((x) => x.id)).toEqual([b.id, a.id])
    expect(l[0].clienteNome).toBe('Segundo')
    expect(l[0].total).toBeGreaterThan(0)
    expect(l[0]).toMatchObject({ os: b.os, atendente: 'Ana', status: 'aguardando' })
  })

  test('orçamento inexistente dá erro em pt-BR', () => {
    expect(() => repo.lerOrcamento(9999)).toThrow(/Orçamento não encontrado/)
  })
})

describe('OS nunca volta para trás', () => {
  test('config antiga não faz a OS regredir; subir proximaOs vale', () => {
    const a = repo.salvarOrcamento(novo(repo))
    const antiga = { ...repo.lerConfigOrcamento(), proximaOs: 1 }
    repo.salvarConfigOrcamento({ ...antiga, validadeDias: 45 })
    expect(repo.lerConfigOrcamento().proximaOs).toBe(a.os + 1)
    expect(repo.lerConfigOrcamento().validadeDias).toBe(45)
    expect(repo.salvarOrcamento(novo(repo)).os).toBe(a.os + 1)
    repo.salvarConfigOrcamento({ ...repo.lerConfigOrcamento(), proximaOs: 2000 })
    expect(repo.salvarOrcamento(novo(repo)).os).toBe(2000)
  })

  test('contador defasado no banco ainda usa a próxima OS livre', () => {
    const a = repo.salvarOrcamento(novo(repo))
    db.prepare("UPDATE config SET valor = ? WHERE chave = 'configOrcamento'")
      .run(JSON.stringify({ ...repo.lerConfigOrcamento(), proximaOs: 1 }))
    const b = repo.salvarOrcamento(novo(repo))
    expect(b.os).toBe(a.os + 1)
    expect(repo.lerConfigOrcamento().proximaOs).toBe(a.os + 2)
  })

  test('cliente sem nome: cliente_id nulo e snapshot com id null', () => {
    const o = novo(repo, '  ')
    o.cliente.id = 77
    const { id } = repo.salvarOrcamento(o)
    expect(repo.lerOrcamento(id).cliente.id).toBeNull()
    expect((db.prepare('SELECT cliente_id FROM orcamento WHERE id = ?').get(id) as { cliente_id: number | null }).cliente_id).toBeNull()
  })

  test('ida e volta completa', () => {
    const o = {
      ...novo(repo), desconto: { tipo: 'pct', valor: 10 } as Orcamento['desconto'], pagamento: ['PIX', 'Dinheiro'],
      anexo: 'C:/arq/briefing.pdf', prazo: '5 dias úteis', entradaPct: 30, validadeDias: 15, observacoes: 'Obs\nlinha 2',
      aplicarMinimo: false, status: 'producao' as const,
    }
    const { id } = repo.salvarOrcamento(o)
    const l = repo.lerOrcamento(id)
    expect(l).toEqual({ ...o, aprovadoEm: null, entregueEm: null, canceladoEm: null, ultimoEnvio: null, valorMinimo: repo.lerConfig().valorMinimo, id, os: l.os, versao: 1, cliente: { ...o.cliente, id: l.cliente.id } })
  })

  test('marca d’água: grava, desliga e vai junto na cópia', () => {
    const { id, versao } = repo.salvarOrcamento({ ...novo(repo), marcaDagua: true })
    expect(repo.lerOrcamento(repo.duplicarOrcamento(id)).marcaDagua).toBe(true)
    repo.salvarOrcamento({ ...repo.lerOrcamento(id), marcaDagua: undefined, versao })
    expect(repo.lerOrcamento(id).marcaDagua).toBeUndefined()
  })

  test('valor mínimo congelado: mudar a config depois não altera total salvo nem resumo', () => {
    repo.salvarConfig({ valorMinimo: 5000, passoArredondamento: repo.lerConfig().passoArredondamento })
    const o = novo(repo)
    const e: ItemEntrada = { ...vazio, descricaoLivre: 'x', precoManual: 1000 }
    const barato = { ...o, itens: [itemDoCalculo(e, calcularItem(e, repo.carregarCadastro()), null)] }
    const { id } = repo.salvarOrcamento(barato)
    const total = (): number => (db.prepare('SELECT total FROM orcamento WHERE id = ?').get(id) as { total: number }).total
    expect(total()).toBe(5000)
    expect(repo.lerOrcamento(id).valorMinimo).toBe(5000)
    repo.salvarConfig({ valorMinimo: 9000, passoArredondamento: repo.lerConfig().passoArredondamento })
    const l = repo.lerOrcamento(id)
    expect(resumir(l, repo.lerConfig()).total).toBe(5000)
    // nova gravação mantém o valor congelado
    repo.salvarOrcamento({ ...l, observacoes: 'x' })
    expect(total()).toBe(5000)
    expect(repo.lerOrcamento(id).valorMinimo).toBe(5000)
    // recalcular/aplicar grava o novo mínimo
    repo.salvarOrcamento({ ...repo.lerOrcamento(id), valorMinimo: 9000 })
    expect(total()).toBe(9000)
  })
})
