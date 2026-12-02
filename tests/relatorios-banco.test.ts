import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { itemDoCalculo, orcamentoVazio } from '@shared/orcamento'
import type { Orcamento } from '@shared/orcamento'
import { montarCaixa, montarRelatorio } from '@shared/relatorios'
import { rotaAppPost } from '../src/main/app-api'

const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
const OUT = { de: '2026-10-01', ate: '2026-10-31' }

let dir: string
let db: Database.Database
let repo: Repositorio

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jr-rel-'))
  db = abrirBanco(join(dir, 'teste.db'), { criar: true })
  repo = new Repositorio(db)
})
afterEach(() => {
  try { db.close() } catch { /* já fechado */ }
  rmSync(dir, { recursive: true, force: true })
})

function novo(data = '2026-10-15', nome = 'Cliente Teste'): Orcamento {
  const cad = repo.carregarCadastro()
  const p = [...cad.produtos.values()].find((x) => x.ativo && x.pedeMedida)
  if (!p) throw new Error('sem produto')
  const entrada: ItemEntrada = { ...vazio, produtoId: p.id, larguraCm: 100, alturaCm: 100 }
  const o = orcamentoVazio(repo.lerConfigOrcamento(), 'Ana', data)
  return { ...o, cliente: { ...o.cliente, nome }, itens: [itemDoCalculo(entrada, calcularItem(entrada, cad), p)] }
}
function aprovar(o: Orcamento, aprovadoEm: string, para: 'producao' | 'entregue' = 'producao'): number {
  const { id, versao } = repo.salvarOrcamento(o)
  const a = repo.mudarStatus(id, 'producao', versao)
  if (para === 'entregue') repo.mudarStatus(id, 'entregue', a.versao)
  db.prepare('UPDATE orcamento SET aprovado_em = ? WHERE id = ?').run(aprovadoEm, id)
  return id
}

describe('dadosRelatorio', () => {
  test('traz só producao/entregue aprovados no período, com orçados criados no período', () => {
    const dentro = aprovar(novo(), '2026-10-12T15:00:00.000Z')
    const entregue = aprovar(novo(), '2026-10-20T15:00:00.000Z', 'entregue')
    aprovar(novo(), '2026-09-30T15:00:00.000Z') // aprovado fora do período
    repo.salvarOrcamento(novo()) // aguardando
    const cancelado = repo.salvarOrcamento(novo())
    repo.mudarStatus(cancelado.id, 'cancelado', cancelado.versao)
    aprovar(novo('2026-09-10'), '2026-09-10T15:00:00.000Z')

    const d = repo.dadosRelatorio(OUT)
    expect(d.periodo).toEqual(OUT)
    expect(d.aprovados.map((p) => p.orcamento.id)).toEqual([dentro, entregue])
    expect(d.aprovados[0].aprovadoEm).toBe('2026-10-12T15:00:00.000Z')
    expect(d.aprovados[1].entregueEm).not.toBeNull()
    expect(d.orcados).toHaveLength(5) // 4 em outubro + cancelado; o de setembro fica fora
    expect(d.orcados.every((o) => o.data.startsWith('2026-10'))).toBe(true)
    expect(d.config).toEqual(repo.lerConfig())
    expect(montarRelatorio(d).aprovados).toBe(2)
  })

  test('pedido sem aprovado_em (dado antigo) entra pela entregue_em/data', () => {
    const a = aprovar(novo('2026-08-01'), '2026-10-05T12:00:00.000Z', 'entregue')
    db.prepare('UPDATE orcamento SET aprovado_em = NULL, entregue_em = ? WHERE id = ?').run('2026-10-06T12:00:00.000Z', a)
    const b = aprovar(novo('2026-10-08'), 'x')
    db.prepare('UPDATE orcamento SET aprovado_em = NULL WHERE id = ?').run(b)
    const d = repo.dadosRelatorio(OUT)
    expect(d.aprovados.map((p) => p.orcamento.id)).toEqual([a, b])
    expect(d.aprovados[0].aprovadoEm).toBeNull()
    expect(d.aprovados[1].aprovadoEm).toBeNull()
  })

  test('fornecedorDoMaterial usa o preço padrão atual; categoriaDoItem null para item livre', () => {
    const forn = repo.salvarFornecedor({ id: 0, nome: 'Fornecedor X', ativo: true })
    const forn2 = repo.salvarFornecedor({ id: 0, nome: 'Fornecedor Y', ativo: true })
    const mats = repo.listarMateriais()
    const m1 = mats[0]; const m2 = mats[1]; const m3 = mats[2]
    const base = { materialId: m1.id, custoCompra: 1000, qtdCompra: 1 }
    repo.salvarPreco({ ...base, fornecedorId: forn, padrao: true })
    repo.salvarPreco({ ...base, fornecedorId: forn2, padrao: false })
    repo.salvarPreco({ materialId: m2.id, fornecedorId: forn, custoCompra: 1000, qtdCompra: 1, padrao: true })
    // m2 passa a ter Y como padrão
    const novoPadrao = repo.salvarPreco({ materialId: m2.id, fornecedorId: forn2, custoCompra: 900, qtdCompra: 1, padrao: false })
    repo.definirPadrao(novoPadrao)
    // m3 com padrão sem fornecedor fica fora
    db.prepare('UPDATE material_preco SET fornecedor_id = NULL WHERE material_id = ? AND padrao = 1').run(m3.id)

    const livre: ItemEntrada = { ...vazio, precoManual: 5000, descricaoLivre: 'Serviço avulso' }
    const cad = repo.carregarCadastro()
    const o = novo()
    const comLivre = { ...o, itens: [...o.itens, itemDoCalculo(livre, calcularItem(livre, cad), null)] }
    aprovar(comLivre, '2026-10-12T15:00:00.000Z')

    const d = repo.dadosRelatorio(OUT)
    expect(d.fornecedorDoMaterial[m1.id]).toBe('Fornecedor X')
    expect(d.fornecedorDoMaterial[m2.id]).toBe('Fornecedor Y')
    expect(m3.id in d.fornecedorDoMaterial).toBe(false)
    const cats = d.aprovados[0].categoriaDoItem
    expect(cats).toHaveLength(2)
    expect(typeof cats[0]).toBe('string')
    expect(cats[1]).toBeNull()
  })
})

describe('datas e status no orçamento', () => {
  test('lerOrcamento devolve aprovadoEm/entregueEm/canceladoEm/ultimoEnvio', () => {
    const { id, versao } = repo.salvarOrcamento(novo())
    expect(repo.lerOrcamento(id)).toMatchObject({ aprovadoEm: null, entregueEm: null, canceladoEm: null, ultimoEnvio: null })
    const a = repo.mudarStatus(id, 'producao', versao)
    repo.registrarEnvio(id)
    const e = repo.mudarStatus(id, 'entregue', a.versao)
    const l = repo.lerOrcamento(id)
    expect(l.aprovadoEm).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(l.entregueEm).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(l.ultimoEnvio).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(l.canceladoEm).toBeNull()
    const outro = repo.salvarOrcamento(novo())
    repo.mudarStatus(outro.id, 'cancelado', outro.versao)
    expect(repo.lerOrcamento(outro.id).canceladoEm).not.toBeNull()
    expect(e.versao).toBeGreaterThan(a.versao)
  })

  test('salvarOrcamento não altera o status gravado', () => {
    const { id, versao } = repo.salvarOrcamento(novo())
    const a = repo.mudarStatus(id, 'producao', versao)
    const velho = { ...repo.lerOrcamento(id), status: 'aguardando' as const, observacoes: 'mudou', versao: a.versao }
    const r = repo.salvarOrcamento(velho)
    expect(r.versao).toBe(a.versao + 1)
    const l = repo.lerOrcamento(id)
    expect(l.status).toBe('producao')
    expect(l.observacoes).toBe('mudou')
  })
})

describe('logo', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo='
  test('salvarLogo recusa tipo que não seja png/jpeg e acima de 2 MB; null limpa', () => {
    expect(repo.lerLogo()).toBeNull()
    repo.salvarLogo(PNG)
    expect(repo.lerLogo()).toBe(PNG)
    repo.salvarLogo('data:image/jpeg;base64,/9j/4AAQ')
    expect(repo.lerLogo()).toBe('data:image/jpeg;base64,/9j/4AAQ')

    for (const ruim of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:image/gif;base64,R0lGOD', 'data:text/html;base64,PGI+', 'http://x/logo.png', 'abc', 'data:image/png;base64,@@@']) {
      expect(() => repo.salvarLogo(ruim)).toThrow('A logo precisa ser uma imagem PNG ou JPEG.')
    }
    const MB2 = 2 * 1024 * 1024
    const base64De = (bytes: number): string => 'A'.repeat(Math.ceil(bytes / 3) * 4)
    expect(() => repo.salvarLogo(`data:image/png;base64,${base64De(MB2 + 3)}`)).toThrow('A logo é grande demais. Use uma imagem de até 2 MB.')
    expect(repo.lerLogo()).toBe('data:image/jpeg;base64,/9j/4AAQ') // recusas não mexem no que estava salvo
    expect(() => repo.salvarLogo(`data:image/png;base64,${base64De(MB2 - 2)}`)).not.toThrow() // logo abaixo do limite passa

    repo.salvarLogo(null)
    expect(repo.lerLogo()).toBeNull()
  })
})

describe('configOrcamento', () => {
  test('salvarConfigOrcamento com proximaOs menor mantém o atual', () => {
    const c = repo.lerConfigOrcamento()
    repo.salvarConfigOrcamento({ ...c, proximaOs: c.proximaOs + 10 })
    repo.salvarConfigOrcamento({ ...c, proximaOs: 1, validadeDias: 7 })
    const depois = repo.lerConfigOrcamento()
    expect(depois.proximaOs).toBe(c.proximaOs + 10)
    expect(depois.validadeDias).toBe(7)
  })
})

describe('dadosCaixa', () => {
  test('traz os aprovados de qualquer data (sem cancelado/aguardando) e o caixa conta o restante no mês da entrega', () => {
    const antes = aprovar(novo('2026-09-10'), '2026-09-10T15:00:00.000Z', 'entregue')
    db.prepare('UPDATE orcamento SET entregue_em = ? WHERE id = ?').run('2026-10-07T15:00:00.000Z', antes)
    const pendente = aprovar(novo(), '2026-10-12T15:00:00.000Z')
    repo.salvarOrcamento(novo())
    const c = repo.salvarOrcamento(novo())
    repo.mudarStatus(c.id, 'cancelado', c.versao)

    const d = repo.dadosCaixa(OUT)
    expect(d.pedidos.map((p) => p.orcamento.id)).toEqual([antes, pendente])
    expect(d.config).toEqual(repo.lerConfig())
    const caixa = montarCaixa(d)
    expect(caixa.movimentos.map((m) => [m.id, m.tipo])).toEqual([[antes, 'restante'], [pendente, 'entrada']])
    expect(caixa.aReceber.map((a) => a.id)).toEqual([pendente])
  })
})

describe('celular', () => {
  test('recalcular um item no celular mantém o terceirizado da entrada', () => {
    const entrada: ItemEntrada = { ...vazio, descricaoLivre: 'Fachada', precoManual: 9000, terceirizado: { fornecedorId: 1, fornecedorNome: 'Gráfica Sul', custo: 4000 } }
    const r = rotaAppPost(repo, '/api/app/calcular', { entrada }) as { item: { entrada: ItemEntrada; calculado: { material: number } } }
    expect(r.item.entrada.terceirizado).toEqual(entrada.terceirizado)
    expect(r.item.calculado.material).toBe(4000)
  })
})
