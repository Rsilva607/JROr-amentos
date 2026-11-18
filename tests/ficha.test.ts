import { createRequire } from 'module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { migrar, VERSAO_ATUAL } from '../src/main/db/migracoes'
import { Repositorio } from '../src/main/db/repositorio'
import { iniciarServidorFicha } from '../src/main/ficha-servidor'
import type { ServidorFicha } from '../src/main/ficha-servidor'
import { LIMITE_LINHAS, temCamiseta, totalPecas, validarFicha } from '@shared/ficha'
import type { FichaCamisetas, ModeloFicha } from '@shared/ficha'
import { orcamentoVazio } from '@shared/orcamento'

type Item = { nome: string; tam: string; manga: string; qtd: number; modelo: string; conferir: boolean }
const lerWhats = createRequire(import.meta.url)('../src/main/ficha/ler-whats.js') as (t: string, m?: string) => { itens: Item[]; ignoradas: string[] }

const modeloVazio = (): ModeloFicha => ({
  entrega: '', gola: '', acabamento: '', corGola: '', punho: '', bolso: '', tecido: '', tecidoOutro: '', arte: '', local: '', obs: '',
  layout: [null, null, null, null], linhas: [],
})
const linha = (nome: string, tam: string, manga: 'Curta' | 'Longa' | '', qtd: number | null = 1): ModeloFicha['linhas'][number] =>
  ({ nome, modelo: '', tam, manga, qtd, obs: '' })

const ficha = (...modelos: unknown[]): FichaCamisetas => ({ modelos }) as FichaCamisetas
const fichaVazia = (): FichaCamisetas => ficha(modeloVazio())

let dir: string
let db: Database.Database
let repo: Repositorio
let idOrc: number

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jr-ficha-'))
  db = abrirBanco(join(dir, 't.db'), { criar: true })
  repo = new Repositorio(db)
  const o = orcamentoVazio(repo.lerConfigOrcamento(), 'Ana', '2026-11-18')
  idOrc = repo.salvarOrcamento({ ...o, cliente: { ...o.cliente, nome: 'Escola Tia Lu', telefone: '(67) 99999-0000' }, prazo: '10 dias úteis' }).id
})
afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })

describe('leitor da lista do WhatsApp', () => {
  test('mesmos casos da referência', () => {
    const msg = `[18/11/2026 09:12] Cliente: Bom dia! Segue a lista das camisetas
Tio Dani XGGG manga longa
18/11/2026 09:13 - Cliente: Diogo - M
• Vine 9 anos
2) Waguinho G
Tininh@ tam G 😁
Lolo - 10 anos
Mariazinha 9anos
wesley gg
Silva G, Playboy G
Ailton GG ML
Willian XG (2)
Mônica P
2 G sem nome
Zé médio
Kaká 10
obrigado!!`
    const { itens, ignoradas } = lerWhats(msg, 'Curta')
    expect(itens.map((i) => `${i.nome}|${i.tam}|${i.manga}|${i.qtd}`)).toEqual([
      'Tio Dani|XGGG|Longa|1', 'Diogo|M|Curta|1', 'Vine|9 anos|Curta|1', 'Waguinho|G|Curta|1', 'Tininh@|G|Curta|1',
      'Lolo|10 anos|Curta|1', 'Mariazinha|9 anos|Curta|1', 'wesley|GG|Curta|1', 'Silva|G|Curta|1', 'Playboy|G|Curta|1',
      'Ailton|GG|Longa|1', 'Willian|XG|Curta|2', 'Mônica|P|Curta|1', '|G|Curta|2', 'Zé|M|Curta|1', 'Kaká|10 anos|Curta|1',
    ])
    expect(ignoradas).toEqual(['[18/11/2026 09:12] Cliente: Bom dia! Segue a lista das camisetas', 'obrigado!!'])
  })

  test('manga curta e longa na mesma linha viram duas peças', () => {
    expect(lerWhats('Tio Dani GG manga longa e manga curta').itens.map((i) => i.manga)).toEqual(['Longa', 'Curta'])
  })

  // nome|tam|manga|qtd|modelo|! (o ! marca linha para conferir)
  const ver = (t: string): string[] => lerWhats(t, 'Curta').itens.map((i) => `${i.nome}|${i.tam}|${i.manga}|${i.qtd}|${i.modelo}|${i.conferir ? '!' : ''}`)

  test('conversa do WhatsApp grudada numa linha só, com quantidade.tamanho', () => {
    const msg = '[9:14 AM, 17/11/2026] GRUPO OS GURI PAI: Vine 1.9 anos[9:14 AM, 17/11/2026] GRUPO OS GURI PAI: Waguinho 1.G' +
      '[9:14 AM, 17/11/2026] GRUPO OS GURI PAI: Tininh@1.G[9:14 AM, 17/11/2026] GRUPO OS GURI PAI: Lolo 10.anos' +
      '[9:14 AM, 17/11/2026] GRUPO OS GURI PAI: Mariazinha 9.anos[9:14 AM, 17/11/2026] GRUPO OS GURI PAI: Wesley 1.GG'
    expect(ver(msg)).toEqual([
      'Vine|9 anos|Curta|1||', 'Waguinho|G|Curta|1||', 'Tininh@|G|Curta|1||',
      'Lolo|10 anos|Curta|1||', 'Mariazinha|9 anos|Curta|1||', 'Wesley|GG|Curta|1||',
    ])
  })

  test('lista numerada grudada: separa pela numeração, mesmo com tamanho G2 colado no número seguinte', () => {
    const msg = '1-Tr leozin 1 camisa g2-fabiano Alves 1 camisa de Natal gg3-Cachorro 1 camisa g24-Cachorro  1camisa de Natal g2' +
      '5-Fumaça 1 camisa longa de natal g6-2 camisa de Natal manga longa gg7-Bispo 001   1 camisa de Natal xg8-2 camisas de natal sem nome gg' +
      '9- 1camisa sem nome g10-Aylla 1 camisa natal 8 anos11-Fabio camisa natal m12-Juruna 1 camisa g313-Robson 1 camisa xgg'
    expect(ver(msg)).toEqual([
      'Tr leozin|G|Curta|1||', 'fabiano Alves|GG|Curta|1|Natal|', 'Cachorro|G2|Curta|1||', 'Cachorro|G2|Curta|1|Natal|',
      'Fumaça|G|Longa|1|Natal|', '|GG|Longa|2|Natal|', 'Bispo 001|XG|Curta|1|Natal|!', '|GG|Curta|2|Natal|',
      '|G|Curta|1||', 'Aylla|8 anos|Curta|1|Natal|', 'Fabio|M|Curta|1|Natal|', 'Juruna|G3|Curta|1||', 'Robson|XGG|Curta|1||',
    ])
  })

  test('uma por linha, numerada, continua igual', () => {
    expect(ver('1-Tr leozin 1 camisa g\n2-fabiano Alves 1 camisa de Natal gg')).toEqual(['Tr leozin|G|Curta|1||', 'fabiano Alves|GG|Curta|1|Natal|'])
  })

  test('casos duvidosos entram marcados para conferir', () => {
    expect(ver('ANDERSON 1.10ANOS')).toEqual(['ANDERSON|10 anos|Curta|1||'])
    expect(ver('ANDERSON 10')).toEqual(['ANDERSON|10 anos|Curta|1||!']) // número sozinho: tamanho infantil, mas confere
    expect(ver('ANDERSON 2 10')).toEqual(['ANDERSON 2 10||Curta|1||!']) // dois números: não adivinha
    expect(ver('Lolo 10a')).toEqual(['Lolo|10 anos|Curta|1||!'])
    expect(ver('Lolo infantil 10')).toEqual(['Lolo|10 anos|Curta|1||!'])
  })
})

describe('validarFicha e totalPecas', () => {
  test('aceita a ficha e descarta campos desconhecidos', () => {
    const f = { extra: 1, modelos: [{ ...modeloVazio(), extra: 'x', linhas: [{ ...linha('Ana', 'P', 'Curta'), lixo: 1 }] }, { ...modeloVazio(), gola: 'Polo' }] }
    expect(validarFicha(f)).toEqual(ficha({ ...modeloVazio(), linhas: [linha('Ana', 'P', 'Curta')] }, { ...modeloVazio(), gola: 'Polo' }))
  })

  test('guarda a marca de conferir só quando ligada', () => {
    const v = validarFicha(ficha({ ...modeloVazio(), linhas: [{ ...linha('A', 'P', 'Curta'), conferir: true }, { ...linha('B', 'P', 'Curta'), conferir: false }] }))
    expect(v.modelos[0].linhas).toEqual([{ ...linha('A', 'P', 'Curta'), conferir: true }, linha('B', 'P', 'Curta')])
    expect(() => validarFicha(ficha({ ...modeloVazio(), linhas: [{ ...linha('A', 'P', 'Curta'), conferir: 'sim' }] }))).toThrow('conferir da linha 1')
  })

  test('recusa tipos errados, textos longos, linhas demais e layout fora de anexos', () => {
    expect(() => validarFicha(null)).toThrow('Ficha inválida')
    expect(() => validarFicha({ modelos: [] })).toThrow('pelo menos um modelo')
    expect(() => validarFicha(modeloVazio())).toThrow('pelo menos um modelo')
    expect(() => validarFicha(ficha(modeloVazio(), { ...modeloVazio(), gola: 3 }))).toThrow('modelo 2: gola precisa ser texto')
    expect(() => validarFicha(ficha({ ...modeloVazio(), gola: 3 }))).toThrow('gola precisa ser texto')
    expect(() => validarFicha(ficha({ ...modeloVazio(), obs: 'x'.repeat(201) }))).toThrow('200 caracteres')
    expect(() => validarFicha(ficha({ ...modeloVazio(), linhas: Array.from({ length: LIMITE_LINHAS + 1 }, () => linha('', '', '')) }))).toThrow('mais de 500 linhas')
    expect(() => validarFicha(ficha({ ...modeloVazio(), linhas: [{ ...linha('A', 'P', 'Curta'), manga: 'Média' }] }))).toThrow('manga da linha 1')
    expect(() => validarFicha(ficha({ ...modeloVazio(), linhas: [linha('A', 'P', 'Curta', 1.5)] }))).toThrow('quantidade da linha 1')
    expect(() => validarFicha(ficha({ ...modeloVazio(), layout: ['../banco.db', null, null, null] }))).toThrow('fora da pasta de anexos')
    expect(() => validarFicha(ficha({ ...modeloVazio(), layout: [null] }))).toThrow('4 quadros')
  })

  test('botão só em orçamento com camiseta (nome do produto ou descrição)', () => {
    expect(temCamiseta([{ produtoNome: 'Camiseta Sublimação - Manga Curta', descricao: 'x' }])).toBe(true)
    expect(temCamiseta([{ produtoNome: null, descricao: '30 CAMISETAS polo' }])).toBe(true)
    expect(temCamiseta([{ produtoNome: 'Bandeira - Tecido', descricao: 'Bandeira' }, { produtoNome: 'Placa', descricao: 'Placa' }])).toBe(false)
    expect(temCamiseta([])).toBe(false)
  })

  test('total de peças: sem quantidade vale 1 se a linha tiver algo; linha vazia não conta', () => {
    expect(totalPecas(ficha({ ...modeloVazio(), linhas: [linha('Ana', 'P', 'Curta', 3), linha('Bia', '', '', null), linha('', '', '', null)] }))).toBe(4)
    expect(totalPecas(ficha({ ...modeloVazio(), linhas: [linha('Ana', 'P', 'Curta', 3)] }, { ...modeloVazio(), linhas: [linha('Bia', 'G', 'Longa', 10)] }))).toBe(13)
  })
})

describe('banco: migração v6 e ficha', () => {
  test('banco novo já tem a tabela ficha', () => {
    expect(db.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
    expect(VERSAO_ATUAL).toBe(6)
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'ficha'").get()).toBeTruthy()
  })

  test('banco v5 ganha a tabela sem perder os orçamentos', () => {
    db.exec('DROP TABLE ficha')
    db.pragma('user_version = 5')
    migrar(db)
    expect(db.pragma('user_version', { simple: true })).toBe(6)
    expect(repo.lerOrcamento(idOrc).cliente.nome).toBe('Escola Tia Lu')
    expect(repo.lerFicha(idOrc)).toBeNull()
  })

  test('salvar e ler a ficha (ida e volta, upsert); apagar o orçamento apaga a ficha', () => {
    expect(repo.lerFicha(idOrc)).toBeNull()
    const f1 = ficha({ ...modeloVazio(), gola: 'Polo', linhas: [linha('Ana', 'P', 'Curta')] })
    repo.salvarFicha(idOrc, f1)
    expect(repo.lerFicha(idOrc)).toEqual(f1)
    const f2 = ficha({ ...modeloVazio(), gola: 'V', layout: ['anexos/a.png', null, null, null] }, { ...modeloVazio(), tecido: 'Algodão' })
    repo.salvarFicha(idOrc, f2)
    expect(repo.lerFicha(idOrc)).toEqual(f2)
    expect((db.prepare('SELECT COUNT(*) AS n FROM ficha').get() as { n: number }).n).toBe(1)
    expect(repo.lerOrcamento(idOrc).versao).toBe(1) // a ficha não mexe na versão do orçamento
    db.prepare('DELETE FROM orcamento WHERE id = ?').run(idOrc)
    expect(repo.lerFicha(idOrc)).toBeNull()
  })
})

describe('servidor da ficha', () => {
  let s: ServidorFicha
  let url: (caminho: string, token?: string) => string

  beforeEach(async () => {
    s = await iniciarServidorFicha({
      repo, pastaBanco: dir, pagina: '<script src="ler-whats.js?t={{t}}"></script>',
      estaticos: { 'ler-whats.js': { tipo: 'text/javascript', conteudo: 'ok()' } },
    })
    url = (c, token = s.token) => `http://127.0.0.1:${s.porta}${c}${c.includes('?') ? '&' : '?'}t=${token}`
  })
  afterEach(async () => { await s.fechar() })

  test('sem o token certo: 403 em todas as rotas', async () => {
    for (const c of [`/ficha/${idOrc}`, `/api/ficha/${idOrc}`, '/ficha/ler-whats.js', '/anexo?c=anexos/a.png']) {
      expect((await fetch(url(c, 'errado'))).status).toBe(403)
    }
    expect((await fetch(`http://127.0.0.1:${s.porta}/api/ficha/${idOrc}`)).status).toBe(403)
  })

  test('página com o token embutido e arquivos da página', async () => {
    const r = await fetch(url(`/ficha/${idOrc}`))
    expect(r.status).toBe(200)
    expect(await r.text()).toBe(`<script src="ler-whats.js?t=${s.token}"></script>`)
    expect(await (await fetch(url('/ficha/ler-whats.js'))).text()).toBe('ok()')
    expect((await fetch(url('/ficha/nada.js'))).status).toBe(404)
  })

  test('GET devolve o cabeçalho do orçamento, a ficha e o anexo de imagem', async () => {
    repo.salvarOrcamento({ ...repo.lerOrcamento(idOrc), anexo: 'anexos/arte.png' })
    const d = await (await fetch(url(`/api/ficha/${idOrc}`))).json()
    const os = String(repo.lerOrcamento(idOrc).os).padStart(3, '0')
    expect(d).toEqual({
      cabecalho: { os, data: '18/11/2026', cliente: 'Escola Tia Lu', telefone: '(67) 99999-0000', atendente: 'Ana', prazo: '10 dias úteis' },
      ficha: null, anexoOrcamento: 'anexos/arte.png',
    })
  })

  test('anexo que não é imagem não vai para o layout', async () => {
    repo.salvarOrcamento({ ...repo.lerOrcamento(idOrc), anexo: 'anexos/arte.cdr' })
    expect((await (await fetch(url(`/api/ficha/${idOrc}`))).json()).anexoOrcamento).toBeNull()
  })

  test('id inexistente: 404', async () => {
    expect((await fetch(url('/ficha/99999'))).status).toBe(404)
    expect((await fetch(url('/api/ficha/99999'))).status).toBe(404)
    expect((await fetch(url('/api/ficha/99999'), { method: 'PUT', body: JSON.stringify(fichaVazia()) })).status).toBe(404)
  })

  test('PUT grava; corpo inválido dá 400 e não grava', async () => {
    const f = ficha({ ...modeloVazio(), entrega: '25/11', linhas: [linha('Ana', 'P', 'Curta', 2)] })
    const r = await fetch(url(`/api/ficha/${idOrc}`), { method: 'PUT', body: JSON.stringify(f) })
    expect(r.status).toBe(200)
    expect(repo.lerFicha(idOrc)).toEqual(f)

    const ruim = await fetch(url(`/api/ficha/${idOrc}`), { method: 'PUT', body: '{nada' })
    expect(ruim.status).toBe(400)
    const tipo = await fetch(url(`/api/ficha/${idOrc}`), { method: 'PUT', body: JSON.stringify({ modelos: [{ ...f.modelos[0], linhas: 'x' }] }) })
    expect(tipo.status).toBe(400)
    expect((await tipo.json()).erro).toContain('Ficha inválida')
    expect(repo.lerFicha(idOrc)).toEqual(f)
  })

  test('corpo acima de 1 MB: 413', async () => {
    const r = await fetch(url(`/api/ficha/${idOrc}`), { method: 'PUT', body: 'x'.repeat(1024 * 1024 + 1) })
    expect(r.status).toBe(413)
  })

  test('imagem: grava em anexos com nome seguro e é servida de volta; tipo errado dá 415', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const r = await fetch(url(`/api/ficha/${idOrc}/imagem?nome=${encodeURIComponent('..\\fren:te.png')}`), { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: png })
    expect(r.status).toBe(200)
    const { caminho } = await r.json() as { caminho: string }
    expect(caminho).toMatch(/^anexos\/\d{8}-\d{6}-fren_te\.png$/)
    expect(readFileSync(join(dir, caminho))).toEqual(png)
    const volta = await fetch(url(`/anexo?c=${encodeURIComponent(caminho)}`))
    expect(volta.headers.get('content-type')).toBe('image/png')
    expect(Buffer.from(await volta.arrayBuffer())).toEqual(png)

    const pdf = await fetch(url(`/api/ficha/${idOrc}/imagem`), { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: png })
    expect(pdf.status).toBe(415)
  })

  test('anexo: nunca serve arquivo fora de anexos/', async () => {
    writeFileSync(join(dir, 'segredo.png'), 'x')
    mkdirSync(join(dir, 'anexos'), { recursive: true })
    expect((await fetch(url('/anexo?c=' + encodeURIComponent('anexos/../segredo.png')))).status).toBe(403)
    expect((await fetch(url('/anexo?c=' + encodeURIComponent('t.db')))).status).toBe(403)
    expect((await fetch(url('/anexo?c=' + encodeURIComponent(join(dir, 'segredo.png'))))).status).toBe(400)
    expect((await fetch(url('/anexo?c=anexos/nao-existe.png'))).status).toBe(404)
    expect(existsSync(join(dir, 'segredo.png'))).toBe(true)
  })
})
