import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { registrarSistema } from '../src/main/sistema'
import type { DepsSistema } from '../src/main/sistema'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { itemDoCalculo, orcamentoVazio } from '@shared/orcamento'

type Fn = (...a: any[]) => any // eslint-disable-line @typescript-eslint/no-explicit-any
let dir: string
let db: Database.Database
let repo: Repositorio
let canais: Map<string, Fn>
let deps: DepsSistema
let idOrc: number
let os: number
let aberturas: string[]
let destinoEscolhido: string | null
let nomeSugerido: string
let origemAnexo: string | null
const h = (c: string): Fn => canais.get(c)!

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jr-sis-'))
  db = abrirBanco(join(dir, 't.db'))
  repo = new Repositorio(db)
  const cad = repo.carregarCadastro()
  const p = [...cad.produtos.values()].find((x) => x.ativo && x.pedeMedida)!
  const e: ItemEntrada = {
    produtoId: p.id, quantidade: 1, larguraCm: 100, alturaCm: 100, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
    maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
  }
  const o = orcamentoVazio(repo.lerConfigOrcamento(), 'Ana', '2026-10-27')
  const r = repo.salvarOrcamento({ ...o, cliente: { ...o.cliente, nome: 'Érika Vilhalva' }, itens: [itemDoCalculo(e, calcularItem(e, cad), p)] })
  idOrc = r.id; os = r.os
  aberturas = []; destinoEscolhido = join(dir, 'saida.pdf'); nomeSugerido = ''; origemAnexo = null
  deps = {
    pastaBanco: dir, repo,
    gerarPdf: async () => Buffer.from('%PDF-falso'),
    perguntarOndeSalvar: async (n) => { nomeSugerido = n; return destinoEscolhido },
    escolherArquivo: async () => origemAnexo,
    abrirUrl: async (u) => { aberturas.push('url:' + u) },
    abrirCaminho: async (c) => { aberturas.push('arq:' + c) },
  }
  canais = new Map()
  registrarSistema(deps, (c, fn) => { canais.set(c, fn) })
})
afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })

describe('sistema', () => {
  test('salvar PDF grava o buffer no caminho escolhido com nome sugerido', async () => {
    const r = await h('sistema:salvarPdfCliente')(idOrc)
    expect(r).toEqual({ ok: true, valor: join(dir, 'saida.pdf') })
    expect(nomeSugerido).toBe(`Orcamento-${os}-Erika-Vilhalva.pdf`)
    expect(readFileSync(join(dir, 'saida.pdf'), 'utf-8')).toBe('%PDF-falso')
  })

  test('cancelar o diálogo devolve null', async () => {
    destinoEscolhido = null
    expect(await h('sistema:salvarPdfCliente')(idOrc)).toEqual({ ok: true, valor: null })
    expect(existsSync(join(dir, 'saida.pdf'))).toBe(false)
  })

  test('orçamento inexistente devolve erro', async () => {
    expect(await h('sistema:salvarPdfCliente')(99999)).toMatchObject({ ok: false })
  })

  test('WhatsApp recusa URL que não é wa.me', async () => {
    expect(await h('sistema:abrirWhatsapp')('https://evil.com')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirWhatsapp')('https://wa.me.evil.com/x')).toMatchObject({ ok: false })
    expect(aberturas).toEqual([])
    expect(await h('sistema:abrirWhatsapp')('https://wa.me/5511999999999?text=oi')).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['url:https://wa.me/5511999999999?text=oi'])
  })

  test('anexo é copiado para pastaBanco/anexos e o caminho é relativo', async () => {
    origemAnexo = join(dir, 'arte final.png')
    writeFileSync(origemAnexo, 'conteudo')
    const r = await h('sistema:escolherAnexo')()
    expect(r.ok).toBe(true)
    expect(r.valor).toMatch(/^anexos\/\d{8}-\d{6}-arte final\.png$/)
    expect(readFileSync(join(dir, r.valor), 'utf-8')).toBe('conteudo')
  })

  test('cancelar escolha de anexo devolve null', async () => {
    expect(await h('sistema:escolherAnexo')()).toEqual({ ok: true, valor: null })
  })

  test('abrirArquivo resolve relativo contra a pasta do banco', async () => {
    mkdirSync(join(dir, 'anexos'))
    expect(await h('sistema:abrirArquivo')('anexos/a.png')).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['arq:' + join(dir, 'anexos', 'a.png')])
  })

  test('abrirArquivo recusa ../ fora da pasta do banco', async () => {
    expect(await h('sistema:abrirArquivo')('../segredo.txt')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')('anexos/../../segredo.pdf')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')(join(dir, '..', 'x.txt'))).toMatchObject({ ok: false })
    expect(aberturas).toEqual([])
  })

  test('abrirArquivo aceita PDF absoluto fora da pasta', async () => {
    const pdf = join(tmpdir(), 'salvo.pdf')
    expect(await h('sistema:abrirArquivo')(pdf)).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['arq:' + pdf])
  })
})
