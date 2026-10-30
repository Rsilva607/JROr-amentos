import { mkdtempSync, rmSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { aplicarMigracao, migrar } from '../src/main/db/migracoes'
import { Repositorio } from '../src/main/db/repositorio'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import type { Cadastro, Material } from '@shared/motor/tipos'
import type { SeedJson } from '@shared/seed'

const json = JSON.parse(readFileSync(resolve(__dirname, '../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}

let dir: string
let arquivo: string
let db: Database.Database
let repo: Repositorio
const abertos: Database.Database[] = []
const abrir = (): Database.Database => { const d = abrirBanco(arquivo, { criar: true }); abertos.push(d); return d }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jr-banco-'))
  arquivo = join(dir, 'teste.db')
  db = abrir()
  repo = new Repositorio(db)
})
afterEach(() => {
  for (const d of abertos.splice(0)) { try { d.close() } catch { /* já fechado */ } }
  rmSync(dir, { recursive: true, force: true })
})

const mat = (cad: Cadastro, nome: string): Material => {
  const m = [...cad.materiais.values()].find((x) => x.nome === nome)
  if (!m) throw new Error(`sem material ${nome}`)
  return m
}
const total = (cad: Cadastro, nome: string, larguraCm = 100, alturaCm = 100): number => {
  const p = [...cad.produtos.values()].find((x) => x.nome === nome)
  if (!p) throw new Error(`sem produto ${nome}`)
  return calcularItem({ ...vazio, produtoId: p.id, larguraCm, alturaCm }, cad).total as number
}

describe('banco', () => {
  test('pragmas e versão do esquema', () => {
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
    expect(db.pragma('busy_timeout', { simple: true })).toBe(5000)
    expect(db.pragma('journal_mode', { simple: true })).toBe('delete')
    expect(db.pragma('user_version', { simple: true })).toBeGreaterThanOrEqual(1)
  })

  test('aceita :memory:', () => {
    const m = abrirBanco(':memory:')
    expect(new Repositorio(m).carregarCadastro().materiais.size).toBe(json.materiais.length)
    m.close()
  })

  test('banco novo recebe seed e os gabaritos continuam passando', () => {
    const cad = repo.carregarCadastro()
    expect(cad.materiais.size).toBe(json.materiais.length)
    expect(cad.produtos.size).toBe(json.produtos.length)
    expect(cad.acabamentos.size).toBe(json.acabamentos.length)
    expect(cad.config).toEqual(json.config)
    expect(total(cad, 'Placa PVC + adesivo impresso', 60, 40)).toBe(6000)
    expect(total(cad, 'Cavalete', 70, 100)).toBe(25000)
  })

  test('reabrir não duplica o seed', () => {
    db.close()
    const d2 = abrir()
    expect(new Repositorio(d2).listarMateriais()).toHaveLength(json.materiais.length)
  })

  test('exatamente um preço padrão por material', () => {
    const r = db.prepare('select material_id, sum(padrao) as n from material_preco group by material_id').all() as { n: number }[]
    expect(r.length).toBe(json.materiais.length)
    expect(r.every((x) => x.n === 1)).toBe(true)
  })

  test('subir a lona muda banner, cavalete e painel', () => {
    const nomes = ['Banner', 'Cavalete', 'Painel']
    const cad0 = repo.carregarCadastro()
    const lona = mat(cad0, 'Lona brilho')
    const antes = nomes.map((n) => total(cad0, n))
    repo.salvarMaterial({ ...lona, custoCompra: 3500 })
    const cad1 = repo.carregarCadastro()
    const depois = nomes.map((n) => total(cad1, n))
    depois.forEach((v, i) => expect(v).toBeGreaterThan(antes[i]))
    const h = repo.historicoMaterial(lona.id)
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ custoAntigo: 3100, custoNovo: 3500 })
    expect(h[0].data).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  test('salvar com o mesmo custo não grava histórico', () => {
    const lona = mat(repo.carregarCadastro(), 'Lona brilho')
    repo.salvarMaterial({ ...lona, nome: 'Lona brilho 2' })
    expect(repo.historicoMaterial(lona.id)).toHaveLength(0)
    expect(mat(repo.carregarCadastro(), 'Lona brilho 2').custoCompra).toBe(3100)
  })

  test('grava e lê "comprado de X em X cm"; sem valor fica null', () => {
    const vinil = mat(repo.carregarCadastro(), 'Vinil recorte azul comercial')
    expect(vinil.compraCadaCm).toBeNull()
    repo.salvarMaterial({ ...vinil, compraCadaCm: 100 })
    expect(mat(repo.carregarCadastro(), 'Vinil recorte azul comercial').compraCadaCm).toBe(100)
    repo.salvarMaterial({ ...vinil, compraCadaCm: null })
    expect(mat(repo.carregarCadastro(), 'Vinil recorte azul comercial').compraCadaCm).toBeNull()
  })

  test('usadoEm lista os produtos da receita', () => {
    const lona = mat(repo.carregarCadastro(), 'Lona brilho')
    const nomes = repo.usadoEm(lona.id).map((x) => x.nome)
    expect(nomes).toEqual(expect.arrayContaining(['Banner', 'Cavalete', 'Painel']))
  })

  test('não exclui material em uso', () => {
    const lona = mat(repo.carregarCadastro(), 'Lona brilho')
    expect(() => repo.excluirMaterial(lona.id)).toThrow(/Material usado em: .*Painel/)
  })

  test('exclui material sem uso', () => {
    const id = repo.salvarMaterial({ ...mat(repo.carregarCadastro(), 'Lona brilho'), id: 0, nome: 'Sobra' })
    repo.excluirMaterial(id)
    expect(repo.listarMateriais().some((m) => m.id === id)).toBe(false)
    expect(db.prepare('select count(*) as n from material_preco where material_id = ?').get(id)).toEqual({ n: 0 })
  })

  test('reajuste de 8% em Adesivos', () => {
    const cad0 = repo.carregarCadastro()
    const brilho = mat(cad0, 'Adesivo brilho')
    expect(brilho.custoCompra).toBe(2600)
    const n = repo.reajustarCategoria('Adesivos', 8)
    expect(n).toBeGreaterThan(0)
    const cad1 = repo.carregarCadastro()
    expect(mat(cad1, 'Adesivo brilho').custoCompra).toBe(2808)
    expect(repo.historicoMaterial(brilho.id)).toHaveLength(1)
    expect(mat(cad1, 'Lona brilho').custoCompra).toBe(3100)
  })

  test('reajuste ignora materiais inativos', () => {
    const fosco = mat(repo.carregarCadastro(), 'Adesivo fosco')
    repo.desativarMaterial(fosco.id)
    repo.reajustarCategoria('Adesivos', 8)
    expect(mat(repo.carregarCadastro(), 'Adesivo fosco').custoCompra).toBe(fosco.custoCompra)
  })

  test('reajuste em material de lote muda o custo dos lotes', () => {
    const cad0 = repo.carregarCadastro()
    const comLote = [...cad0.materiais.values()].find((m) => m.tipo === 'lote' && m.lotes.length > 0)
    expect(comLote).toBeDefined()
    repo.reajustarCategoria(comLote!.categoria, 10)
    const depois = repo.carregarCadastro().materiais.get(comLote!.id)!
    depois.lotes.forEach((l, i) => expect(l.custo).toBe(Math.round(comLote!.lotes[i].custo * 1.1)))
    expect(repo.historicoMaterial(comLote!.id)).toHaveLength(1)
  })

  test('duplicar produto copia receita', () => {
    const painel = [...repo.carregarCadastro().produtos.values()].find((p) => p.nome === 'Painel')!
    const novoId = repo.duplicarProduto(painel.id)
    const copia = repo.carregarCadastro().produtos.get(novoId)!
    expect(copia.nome).toBe('Painel (cópia)')
    expect(copia.componentes).toEqual(painel.componentes)
    expect(copia.acabamentos).toEqual(painel.acabamentos)
    expect(copia.faixas).toEqual(painel.faixas)
    expect(novoId).not.toBe(painel.id)
  })

  test('alternar favorito', () => {
    const p = repo.listarProdutos()[0]
    repo.alternarFavorito(p.id)
    expect(repo.listarProdutos().find((x) => x.id === p.id)!.favorito).toBe(!p.favorito)
  })

  test('material inativo continua calculando com aviso', () => {
    const cad0 = repo.carregarCadastro()
    const lona = mat(cad0, 'Lona brilho')
    const antes = total(cad0, 'Painel')
    repo.desativarMaterial(lona.id)
    const cad1 = repo.carregarCadastro()
    const p = [...cad1.produtos.values()].find((x) => x.nome === 'Painel')!
    const r = calcularItem({ ...vazio, produtoId: p.id, larguraCm: 100, alturaCm: 100 }, cad1)
    expect(r.total).toBe(antes)
    expect(r.avisos.join(' ')).toMatch(/inativo/i)
  })

  test('vários fornecedores: trocar o padrão muda o custo', () => {
    const lona = mat(repo.carregarCadastro(), 'Lona brilho')
    const id = repo.salvarPreco({ materialId: lona.id, fornecedorId: null, custoCompra: 2900, qtdCompra: 1, padrao: false })
    expect(repo.listarPrecos(lona.id).length).toBeGreaterThanOrEqual(2)
    repo.definirPadrao(id)
    expect(repo.listarPrecos(lona.id).filter((p) => p.padrao)).toHaveLength(1)
    expect(mat(repo.carregarCadastro(), 'Lona brilho').custoCompra).toBe(2900)
  })

  test('listarMateriais traz o fornecedor do preço padrão', () => {
    const lona = mat(repo.carregarCadastro(), 'Lona brilho')
    const padrao = repo.listarPrecos(lona.id).find((p) => p.padrao)!
    repo.salvarPreco({ ...padrao, fornecedorId: null })
    expect(repo.listarMateriais().find((m) => m.id === lona.id)!.fornecedorId).toBeNull()
    const fid = repo.salvarFornecedor({ id: 0, nome: 'Sinal Vinil', ativo: true })
    repo.salvarPreco({ ...padrao, fornecedorId: fid })
    expect(repo.listarMateriais().find((m) => m.id === lona.id)!.fornecedorId).toBe(fid)
  })

  test('salvarPreco no preço padrão grava histórico', () => {
    const lona = mat(repo.carregarCadastro(), 'Lona brilho')
    const padrao = repo.listarPrecos(lona.id).find((p) => p.padrao)!
    repo.salvarPreco({ ...padrao, custoCompra: 3300 })
    const h = repo.historicoMaterial(lona.id)
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ custoAntigo: 3100, custoNovo: 3300 })
    expect(mat(repo.carregarCadastro(), 'Lona brilho').custoCompra).toBe(3300)
  })

  test('renomear categoria acompanha materiais e produtos', () => {
    const cat = repo.listarCategorias().find((c) => c.nome === 'Adesivos')!
    const cad0 = repo.carregarCadastro()
    const prods = [...cad0.produtos.values()].filter((p) => p.categoria === 'Adesivos').length
    repo.salvarCategoria({ ...cat, nome: 'Adesivos vinil' })
    const cad1 = repo.carregarCadastro()
    expect(mat(cad1, 'Adesivo brilho').categoria).toBe('Adesivos vinil')
    expect([...cad1.produtos.values()].filter((p) => p.categoria === 'Adesivos vinil')).toHaveLength(prods)
    expect([...cad1.materiais.values()].some((m) => m.categoria === 'Adesivos')).toBe(false)
    expect(repo.reajustarCategoria('Adesivos vinil', 8)).toBeGreaterThan(0)
  })

  test('config, empresa, equipe e categorias', () => {
    expect(repo.lerConfig()).toEqual(json.config)
    repo.salvarConfig({ valorMinimo: 6000, passoArredondamento: 50 })
    expect(repo.lerConfig()).toEqual({ valorMinimo: 6000, passoArredondamento: 50 })
    expect(repo.lerEmpresa()).toEqual(json.empresa)
    expect(repo.lerCondicoes()).toEqual(json.condicoes)
    expect(repo.listarEquipe().map((e) => e.nome)).toEqual(json.equipe)
    expect(repo.listarCategorias()).toHaveLength(json.categorias.length)
    expect(repo.listarFornecedores()).toHaveLength(json.fornecedores.length)
  })

  test('dois Repositorio no mesmo arquivo gravam sem perder dado', () => {
    const repo2 = new Repositorio(abrir())
    const cad = repo.carregarCadastro()
    const a = mat(cad, 'Lona brilho')
    const b = mat(cad, 'Lona fosca')
    for (let i = 1; i <= 20; i++) {
      repo.salvarMaterial({ ...a, custoCompra: 3100 + i })
      repo2.salvarMaterial({ ...b, custoCompra: 4000 + i })
    }
    for (const r of [repo, repo2]) {
      const c = r.carregarCadastro()
      expect(mat(c, 'Lona brilho').custoCompra).toBe(3120)
      expect(mat(c, 'Lona fosca').custoCompra).toBe(4020)
    }
    expect(repo2.historicoMaterial(a.id)).toHaveLength(20)
  })
})

describe('migrações concorrentes', () => {
  test('aplicar de novo com leitura antiga de user_version não falha nem estraga o esquema', () => {
    expect(() => aplicarMigracao(db, 0)).not.toThrow()
    expect(() => migrar(db)).not.toThrow()
    const n = (db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'material'").get() as { n: number }).n
    expect(n).toBe(1)
  })
})

describe('migração v3: condições do orçamento', () => {
  const antigas = [
    'Só trabalhamos após a confirmação do sinal estipulado na Ordem de Serviço.',
    'Não fazemos devolução de valores em caso de cancelamento do pedido.',
    'Orçamento válido por 30 dias corridos.',
    'Limite de 4 alterações gratuitas na arte; acima disso, acréscimo de R$ 25,00 por alteração.',
  ]
  const gravar = (v: unknown): void => {
    db.prepare("INSERT INTO config (chave, valor) VALUES ('condicoes', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run(JSON.stringify(v))
    db.pragma('user_version = 2')
  }

  test('lista padrão antiga de 4 itens vira os 7 itens', () => {
    gravar(antigas)
    aplicarMigracao(db, 2) // só a v3 (o banco de teste já está na v4)
    expect(db.pragma('user_version', { simple: true })).toBe(3)
    expect(repo.lerCondicoes()).toEqual(json.condicoes)
    expect(repo.lerCondicoes()).toHaveLength(7)
  })

  test('lista editada pelo dono não é tocada', () => {
    const propria = [...antigas.slice(0, 3), 'Entrega em 5 dias úteis.']
    gravar(propria)
    aplicarMigracao(db, 2) // só a v3 (o banco de teste já está na v4)
    expect(repo.lerCondicoes()).toEqual(propria)
    gravar(antigas.slice(0, 4).reverse())
    aplicarMigracao(db, 2) // só a v3 (o banco de teste já está na v4)
    expect(repo.lerCondicoes()).toEqual(antigas.slice(0, 4).reverse())
  })
})
