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
  db = abrirBanco(join(dir, 't.db'), { criar: true })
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
    for (const ruim of ['https://wa.me@evil.com/', 'https://wa.me:444@evil.com/', 'https://wa.me.evil.com/', 'javascript:alert(1)', 'not a url']) {
      expect(await h('sistema:abrirWhatsapp')(ruim)).toMatchObject({ ok: false })
    }
    expect(aberturas).toEqual([])
    expect(await h('sistema:abrirWhatsapp')('https://wa.me/5567998124410?text=Ol%C3%A1')).toMatchObject({ ok: true })
    expect(await h('sistema:abrirWhatsapp')('HTTPS://WA.ME/5567998124410')).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['url:https://wa.me/5567998124410?text=Ol%C3%A1', 'url:https://wa.me/5567998124410'])
  })

  test('abrirArquivo recusa caminho de rede mesmo sendo .pdf', async () => {
    expect(await h('sistema:abrirArquivo')('\\\\servidor\\share\\a.pdf')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')('//servidor/share/a.pdf')).toMatchObject({ ok: false })
    expect(aberturas).toEqual([])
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

  test('abrirArquivo relativo só abre dentro de anexos/ (nem o banco, nem a própria pasta)', async () => {
    mkdirSync(join(dir, 'anexos'))
    expect(await h('sistema:abrirArquivo')('t.db')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')('t.db-wal')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')('outra/a.png')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')('anexos')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')(join(dir, 't.db'))).toMatchObject({ ok: false })
    expect(aberturas).toEqual([])
    expect(await h('sistema:abrirArquivo')(join(dir, 'anexos', 'b.png'))).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['arq:' + join(dir, 'anexos', 'b.png')])
  })

  test('escolherAnexo guarda só o nome do arquivo, sem pastas', async () => {
    const pasta = join(dir, 'origem'); mkdirSync(pasta)
    origemAnexo = join(pasta, 'logo cliente.png'); writeFileSync(origemAnexo, 'x')
    const r = await h('sistema:escolherAnexo')()
    expect(r.valor).toMatch(/^anexos\/\d{8}-\d{6}-logo cliente\.png$/)
    expect(existsSync(join(dir, r.valor))).toBe(true)
  })

  test('abrirArquivo recusa ../ fora da pasta do banco', async () => {
    expect(await h('sistema:abrirArquivo')('../segredo.txt')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')('anexos/../../segredo.pdf')).toMatchObject({ ok: false })
    expect(await h('sistema:abrirArquivo')(join(dir, '..', 'x.txt'))).toMatchObject({ ok: false })
    expect(aberturas).toEqual([])
  })

  test('abrirArquivo com banco em rede (UNC) aceita relativo', async () => {
    const canais2 = new Map<string, Fn>()
    registrarSistema({ ...deps, pastaBanco: '\\\\PC-LOJA\\JR' }, (c, fn) => { canais2.set(c, fn) })
    expect(await canais2.get('sistema:abrirArquivo')!('anexos/x.png')).toMatchObject({ ok: true })
    expect(aberturas).toHaveLength(1)
    expect(aberturas[0]).toMatch(/PC-LOJA.JR.anexos.x.png$/)
  })

  test('abrirArquivo aceita PDF absoluto fora da pasta', async () => {
    const pdf = join(tmpdir(), 'salvo.pdf')
    expect(await h('sistema:abrirArquivo')(pdf)).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['arq:' + pdf])
  })
})
