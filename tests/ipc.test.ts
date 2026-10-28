import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { registrarIpc, registrarIpcIndisponivel } from '../src/main/ipc'
import { METODOS_REPO } from '@shared/api'
import type { ItemEntrada } from '@shared/motor/item'

const base: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}

type Fn = (...a: any[]) => any // eslint-disable-line @typescript-eslint/no-explicit-any
let dir: string
let db: Database.Database
let canais: Map<string, Fn>
const chamar = (c: string, ...a: unknown[]): any => canais.get(c)!(...a) // eslint-disable-line @typescript-eslint/no-explicit-any

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jr-ipc-'))
  db = abrirBanco(join(dir, 't.db'), { criar: true })
  canais = new Map()
  registrarIpc(new Repositorio(db), (c, fn) => { canais.set(c, fn) })
})
afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })

const prodId = (nome: string): number =>
  chamar('repo:listarProdutos').valor.find((p: { nome: string }) => p.nome === nome).id

describe('ipc', () => {
  test('calcularItem da placa', async () => {
    const r = await chamar('motor:calcularItem', { ...base, produtoId: prodId('Placa PVC + adesivo impresso'), larguraCm: 60, alturaCm: 40 })
    expect(r).toMatchObject({ ok: true, valor: { total: 6000 } })
  })

  test('excluir material em uso devolve erro', async () => {
    const lona = chamar('repo:listarMateriais').valor.find((m: { nome: string }) => m.nome === 'Lona brilho')
    const r = await chamar('repo:excluirMaterial', lona.id)
    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/Painel/)
  })

  test('gravação invalida o cache', async () => {
    const e = { ...base, produtoId: prodId('Cavalete'), larguraCm: 70, alturaCm: 100 }
    const antes = chamar('motor:calcularItem', e).valor.total
    const lona = chamar('repo:listarMateriais').valor.find((m: { nome: string }) => m.nome === 'Lona brilho')
    expect(chamar('repo:salvarMaterial', { ...lona, custoCompra: lona.custoCompra + 1000 }).ok).toBe(true)
    expect(chamar('motor:calcularItem', e).valor.total).toBeGreaterThan(antes)
  })

  test('todo método tem handler', () => {
    for (const m of METODOS_REPO) expect(canais.has('repo:' + m)).toBe(true)
    expect(canais.has('repo:carregarCadastro')).toBe(false)
  })
})

describe('cache entre computadores (banco compartilhado)', () => {
  test('alteração feita por outra conexão invalida o cache', () => {
    const caminho = join(dir, 'compartilhado.db')
    const dbA = abrirBanco(caminho, { criar: true })
    const dbB = abrirBanco(caminho, { criar: true })
    try {
      const repoA = new Repositorio(dbA)
      const repoB = new Repositorio(dbB)
      const canaisA = new Map<string, Fn>()
      registrarIpc(repoA, (c, fn) => { canaisA.set(c, fn) })
      const e = { ...base, produtoId: repoA.listarProdutos().find((p) => p.nome === 'Cavalete')!.id, larguraCm: 70, alturaCm: 100 }
      const antes = canaisA.get('motor:calcularItem')!(e).valor.total
      const lona = repoB.listarMateriais().find((m) => m.nome === 'Lona brilho')!
      repoB.salvarMaterial({ ...lona, custoCompra: lona.custoCompra + 100000 })
      const depois = canaisA.get('motor:calcularItem')!(e).valor.total
      expect(depois).toBeGreaterThan(antes)
    } finally { dbA.close(); dbB.close() }
  })
})

describe('banco indisponível', () => {
  test('todos os canais repo:* e motor:* respondem erro em pt-BR', () => {
    const c = new Map<string, Fn>()
    registrarIpcIndisponivel((n, fn) => { c.set(n, fn) })
    expect(c.size).toBe(METODOS_REPO.length + 1)
    for (const [, fn] of c) expect(fn()).toEqual({ ok: false, erro: 'Banco de dados indisponível' })
    expect(c.has('repo:listarOrcamentos') && c.has('motor:calcularItem')).toBe(true)
  })
})
