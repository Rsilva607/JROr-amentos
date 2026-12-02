import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { mensagemErroBanco, registrarBanco, registrarSistema } from '../src/main/sistema'
import { gravarConfigLocal, lerConfigLocal } from '../src/main/local'
import type { DepsBanco, DepsSistema } from '../src/main/sistema'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { itemDoCalculo, orcamentoVazio } from '@shared/orcamento'
import { csvRelatorio, montarRelatorio } from '@shared/relatorios'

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
    servidorFicha: async () => ({ porta: 4321, token: 'tok' }),
  }
  canais = new Map()
  registrarSistema(deps, (c, fn) => { canais.set(c, fn) })
})
afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })

describe('sistema', () => {
  test('abrirFicha abre a ficha do orçamento no navegador; id inexistente ou inválido dá erro', async () => {
    expect(await h('sistema:abrirFicha')(idOrc)).toEqual({ ok: true, valor: undefined })
    expect(aberturas).toEqual([`url:http://127.0.0.1:4321/ficha/${idOrc}?t=tok`])
    expect(await h('sistema:abrirFicha')(99999)).toEqual({ ok: false, erro: 'Orçamento não encontrado' })
    expect(await h('sistema:abrirFicha')('1')).toEqual({ ok: false, erro: 'Orçamento inválido' })
    expect(aberturas).toHaveLength(1)
  })

  test('salvar PDF grava o buffer no caminho escolhido com nome sugerido', async () => {
    const r = await h('sistema:salvarPdfCliente')(idOrc)
    expect(r).toEqual({ ok: true, valor: join(dir, 'saida.pdf') })
    expect(nomeSugerido).toBe(`Orcamento-${os}-Erika-Vilhalva.pdf`)
    expect(readFileSync(join(dir, 'saida.pdf'), 'utf-8')).toBe('%PDF-falso')
  })

  test('PDF: aprovado sugere nome de OS, cliente e interno', async () => {
    repo.mudarStatus(idOrc, 'producao', repo.lerOrcamento(idOrc).versao)
    await h('sistema:salvarPdfCliente')(idOrc)
    expect(nomeSugerido).toBe(`OS-${os}-Erika-Vilhalva.pdf`)
    await h('sistema:salvarPdfInterno')(idOrc)
    expect(nomeSugerido).toBe(`OS ${os} - interno.pdf`)
  })

  test('PDF interno: nome Orçamento N - interno.pdf, gera pela rota pdf-interno, grava e abre o arquivo', async () => {
    const rotas: string[] = []
    deps.gerarPdf = async (hash) => { rotas.push(hash); return Buffer.from('%PDF-interno') }
    const r = await h('sistema:salvarPdfInterno')(idOrc)
    expect(r).toEqual({ ok: true, valor: join(dir, 'saida.pdf') })
    expect(nomeSugerido).toBe(`Orçamento ${os} - interno.pdf`)
    expect(rotas).toEqual([`pdf-interno=${idOrc}`])
    expect(readFileSync(join(dir, 'saida.pdf'), 'utf-8')).toBe('%PDF-interno')
    expect(aberturas).toEqual(['arq:' + join(dir, 'saida.pdf')])
  })

  test('PDF interno: cancelar não gera nem abre; orçamento inexistente dá erro', async () => {
    destinoEscolhido = null
    expect(await h('sistema:salvarPdfInterno')(idOrc)).toEqual({ ok: true, valor: null })
    expect(aberturas).toEqual([])
    expect(await h('sistema:salvarPdfInterno')(99999)).toMatchObject({ ok: false })
  })

  test('PDF do mês: mês fechado usa Controle JR AAAA-MM.pdf, gera pela rota pdf-mes, grava e abre', async () => {
    const rotas: string[] = []
    deps.gerarPdf = async (hash) => { rotas.push(hash); return Buffer.from('%PDF-mes') }
    const r = await h('sistema:salvarPdfMes')({ de: '2026-10-01', ate: '2026-10-31' })
    expect(r).toEqual({ ok: true, valor: join(dir, 'saida.pdf') })
    expect(nomeSugerido).toBe('Controle JR 2026-10.pdf')
    expect(rotas).toEqual(['pdf-mes=2026-10-01,2026-10-31'])
    expect(readFileSync(join(dir, 'saida.pdf'), 'utf-8')).toBe('%PDF-mes')
    expect(aberturas).toEqual(['arq:' + join(dir, 'saida.pdf')])
  })

  test('PDF do mês: período personalizado entra no nome; relatório usa Relatório JR e a rota pdf-relatorio', async () => {
    const rotas: string[] = []
    deps.gerarPdf = async (hash) => { rotas.push(hash); return Buffer.from('%PDF') }
    await h('sistema:salvarPdfMes')({ de: '2026-10-05', ate: '2026-10-20' })
    expect(nomeSugerido).toBe('Controle JR 2026-10-05 a 2026-10-20.pdf')
    await h('sistema:salvarPdfRelatorio')({ de: '2026-10-01', ate: '2026-10-31' })
    expect(nomeSugerido).toBe('Relatório JR 2026-10.pdf')
    expect(rotas).toEqual(['pdf-mes=2026-10-05,2026-10-20', 'pdf-relatorio=2026-10-01,2026-10-31'])
  })

  test('PDF do mês e do relatório: cancelar não gera nem abre; período inválido dá erro sem gerar', async () => {
    let geradas = 0
    deps.gerarPdf = async () => { geradas++; return Buffer.from('%PDF') }
    destinoEscolhido = null
    expect(await h('sistema:salvarPdfMes')({ de: '2026-10-01', ate: '2026-10-31' })).toEqual({ ok: true, valor: null })
    expect(await h('sistema:salvarPdfRelatorio')({ de: '2026-10-01', ate: '2026-10-31' })).toEqual({ ok: true, valor: null })
    destinoEscolhido = join(dir, 'saida.pdf')
    for (const ruim of [null, {}, { de: '2026-10-31', ate: '2026-10-01' }, { de: '2026-13-01', ate: '2026-13-02' }, { de: '2026-10-01', ate: '2026-10-31,#x' }]) {
      expect(await h('sistema:salvarPdfMes')(ruim)).toMatchObject({ ok: false })
      expect(await h('sistema:salvarPdfRelatorio')(ruim)).toMatchObject({ ok: false })
      expect(await h('sistema:salvarCsv')(ruim)).toMatchObject({ ok: false })
    }
    expect(geradas).toBe(0)
    expect(aberturas).toEqual([])
  })

  test('CSV: grava csvRelatorio(montarRelatorio(dadosRelatorio)) com o nome Relatório JR AAAA-MM.csv', async () => {
    const p = { de: '2026-10-01', ate: '2026-10-31' }
    destinoEscolhido = join(dir, 'saida.csv')
    const r = await h('sistema:salvarCsv')(p)
    expect(r).toEqual({ ok: true, valor: join(dir, 'saida.csv') })
    expect(nomeSugerido).toBe('Relatório JR 2026-10.csv')
    expect(readFileSync(join(dir, 'saida.csv'), 'utf-8')).toBe(csvRelatorio(montarRelatorio(repo.dadosRelatorio(p))))
    expect(aberturas).toEqual(['arq:' + join(dir, 'saida.csv')])
    destinoEscolhido = null
    expect(await h('sistema:salvarCsv')(p)).toEqual({ ok: true, valor: null })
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

  test('abrirArquivo nunca abre programa ou script, mesmo dentro de anexos', async () => {
    expect(await h('sistema:abrirArquivo')('anexos/foto.exe')).toMatchObject({ ok: false, erro: 'Este tipo de arquivo não pode ser aberto pelo programa' })
    expect(await h('sistema:abrirArquivo')('anexos/a.BAT')).toMatchObject({ ok: false })
    expect(aberturas).toEqual([])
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

  test('lerAnexoImagem devolve a imagem do anexo como data URL', async () => {
    mkdirSync(join(dir, 'anexos'))
    writeFileSync(join(dir, 'anexos', 'arte.png'), 'png!')
    writeFileSync(join(dir, 'anexos', 'Foto.JPG'), 'jpg!')
    expect(await h('sistema:lerAnexoImagem')('anexos/arte.png')).toEqual({ ok: true, valor: `data:image/png;base64,${Buffer.from('png!').toString('base64')}` })
    expect(await h('sistema:lerAnexoImagem')('anexos/Foto.JPG')).toEqual({ ok: true, valor: `data:image/jpeg;base64,${Buffer.from('jpg!').toString('base64')}` })
  })

  test('lerAnexoImagem: PDF, Corel e arquivo sumido não viram imagem (null)', async () => {
    mkdirSync(join(dir, 'anexos'))
    writeFileSync(join(dir, 'anexos', 'arte.pdf'), 'x')
    writeFileSync(join(dir, 'anexos', 'arte.cdr'), 'x')
    expect(await h('sistema:lerAnexoImagem')('anexos/arte.pdf')).toEqual({ ok: true, valor: null })
    expect(await h('sistema:lerAnexoImagem')('anexos/arte.cdr')).toEqual({ ok: true, valor: null })
    expect(await h('sistema:lerAnexoImagem')('anexos/sumiu.png')).toEqual({ ok: true, valor: null })
  })

  test('lerAnexoImagem só lê dentro de anexos/', async () => {
    writeFileSync(join(dir, 'fora.png'), 'x')
    expect(await h('sistema:lerAnexoImagem')('fora.png')).toMatchObject({ ok: false })
    expect(await h('sistema:lerAnexoImagem')('anexos/../fora.png')).toMatchObject({ ok: false })
    expect(await h('sistema:lerAnexoImagem')(join(dir, 'fora.png'))).toMatchObject({ ok: false })
  })

  test('abrirArquivo aceita PDF absoluto fora da pasta', async () => {
    const pdf = join(tmpdir(), 'salvo.pdf')
    expect(await h('sistema:abrirArquivo')(pdf)).toMatchObject({ ok: true })
    expect(aberturas).toEqual(['arq:' + pdf])
  })
})

describe('banco por computador', () => {
  let userData: string
  let docs: string
  let reinicios: number
  let arquivoBanco: string | null
  let pastaEscolhida: string | null
  let arquivoBackup: string | null
  let perguntas: string[]
  let resposta: boolean
  let bancoDeps: DepsBanco
  let c2: Map<string, Fn>
  let lentos: string[]
  const b = (n: string): Fn => c2.get('sistema:' + n)!
  const cfg = (): ReturnType<typeof lerConfigLocal> => lerConfigLocal(userData)

  beforeEach(() => {
    userData = join(dir, 'userData'); docs = join(dir, 'Documentos'); mkdirSync(userData); mkdirSync(docs)
    reinicios = 0; arquivoBanco = null; pastaEscolhida = null; arquivoBackup = null; perguntas = []; resposta = true
    bancoDeps = {
      userData, documentos: docs, db, estado: { aberto: true, caminho: join(dir, 't.db') },
      escolherArquivoBanco: async () => arquivoBanco,
      escolherPasta: async () => pastaEscolhida,
      escolherBackup: async () => arquivoBackup,
      confirmar: async (t) => { perguntas.push(t); return resposta },
      reiniciar: () => { reinicios++ },
      abrirCaminho: async (c) => { aberturas.push('arq:' + c) },
      acessar: async (c) => (lentos.some((l) => c.startsWith(l)) ? 'tempo' : 'ok'),
    }
    lentos = []
    c2 = new Map()
    registrarBanco(bancoDeps, (c, fn) => { c2.set(c, fn) })
  })

  test('estadoBanco devolve o estado recebido', async () => {
    expect(await b('estadoBanco')()).toEqual({ ok: true, valor: { aberto: true, caminho: join(dir, 't.db') } })
  })

  test('escolherBanco valida, grava o caminho local e só então reinicia', async () => {
    const outro = join(dir, 'outro.db')
    abrirBanco(outro, { criar: true }).close()
    arquivoBanco = outro
    let gravadoNoReinicio: string | null = null
    bancoDeps.reiniciar = () => { reinicios++; gravadoNoReinicio = cfg().caminhoBanco }
    c2 = new Map(); registrarBanco(bancoDeps, (c, fn) => { c2.set(c, fn) })
    expect(await b('escolherBanco')()).toEqual({ ok: true, valor: outro })
    expect(gravadoNoReinicio).toBe(outro)
    expect(reinicios).toBe(1)
  })

  test('escolherBanco com a configuração legível mantém pasta e backup automático', async () => {
    const outro = join(dir, 'outro.db')
    abrirBanco(outro, { criar: true }).close()
    arquivoBanco = outro
    gravarConfigLocal(userData, { caminhoBanco: join(dir, 'velho.db'), pastaBackup: 'D:\Backups', backupAutomatico: true })
    expect(await b('escolherBanco')()).toMatchObject({ ok: true })
    expect(cfg()).toEqual({ caminhoBanco: outro, pastaBackup: 'D:\Backups', backupAutomatico: true })
  })

  test('escolherBanco depois de config danificada marca para conferir o backup; infoBanco avisa e definirBackup limpa', async () => {
    const outro = join(dir, 'outro.db')
    abrirBanco(outro, { criar: true }).close()
    arquivoBanco = outro
    writeFileSync(join(userData, 'config-local.json'), '{ isto nao e json')
    expect(await b('escolherBanco')()).toMatchObject({ ok: true })
    expect(cfg()).toEqual({ caminhoBanco: outro, pastaBackup: null, backupAutomatico: false, revisarBackup: true })
    expect((await b('infoBanco')()).valor).toMatchObject({ revisarBackup: true })
    await b('definirBackup')({ backupAutomatico: false })
    expect(cfg()).toEqual({ caminhoBanco: outro, pastaBackup: null, backupAutomatico: false })
    expect((await b('infoBanco')()).valor).not.toHaveProperty('revisarBackup')
  })

  test('escolherBanco cancelado não grava nem reinicia', async () => {
    expect(await b('escolherBanco')()).toEqual({ ok: true, valor: null })
    expect(existsSync(join(userData, 'config-local.json'))).toBe(false)
    expect(reinicios).toBe(0)
  })

  test('escolherBanco com arquivo inválido devolve erro e não grava', async () => {
    const lixo = join(dir, 'lixo.db')
    writeFileSync(lixo, 'nada de banco aqui '.repeat(20))
    arquivoBanco = lixo
    expect(await b('escolherBanco')()).toMatchObject({ ok: false })
    expect(existsSync(join(userData, 'config-local.json'))).toBe(false)
    expect(reinicios).toBe(0)
  })

  test('criarBanco cria jr-orcamentos.db na pasta, grava o caminho novo e reinicia', async () => {
    const pasta = join(dir, 'Dados'); mkdirSync(pasta)
    pastaEscolhida = pasta
    const r = await b('criarBanco')()
    const novo = join(pasta, 'jr-orcamentos.db')
    expect(r).toEqual({ ok: true, valor: novo })
    expect(cfg().caminhoBanco).toBe(novo)
    expect(reinicios).toBe(1)
    const d = abrirBanco(novo); try { expect(new Repositorio(d).listarOrcamentos().length).toBe(0) } finally { d.close() }
  })

  test('criarBanco numa pasta que já tem banco devolve erro e não grava', async () => {
    const pasta = join(dir, 'Dados'); mkdirSync(pasta)
    writeFileSync(join(pasta, 'jr-orcamentos.db'), 'existente')
    pastaEscolhida = pasta
    expect(await b('criarBanco')()).toMatchObject({ ok: false, erro: expect.stringContaining('Já existe') })
    expect(existsSync(join(userData, 'config-local.json'))).toBe(false)
    expect(readFileSync(join(pasta, 'jr-orcamentos.db'), 'utf-8')).toBe('existente')
    expect(reinicios).toBe(0)
  })

  test('criarBanco cancelado devolve null', async () => {
    expect(await b('criarBanco')()).toEqual({ ok: true, valor: null })
    expect(reinicios).toBe(0)
  })

  test('infoBanco usa a pasta padrão em Documentos e mostra o último backup', async () => {
    let r = await b('infoBanco')()
    expect(r).toEqual({ ok: true, valor: { caminho: join(dir, 't.db'), pastaBackup: join(docs, 'Backups JR'), backupAutomatico: false, ultimoBackup: null } })
    expect(await b('fazerBackupAgora')()).toMatchObject({ ok: true })
    r = await b('infoBanco')()
    expect(typeof r.valor.ultimoBackup).toBe('string')
    expect(Number.isNaN(Date.parse(r.valor.ultimoBackup))).toBe(false)
  })

  test('definirBackup grava só o que veio e preserva o resto', async () => {
    const pasta = join(dir, 'bk')
    expect(await b('definirBackup')({ pastaBackup: pasta })).toEqual({ ok: true, valor: undefined })
    expect(await b('definirBackup')({ backupAutomatico: true })).toEqual({ ok: true, valor: undefined })
    expect(cfg()).toEqual({ caminhoBanco: null, pastaBackup: pasta, backupAutomatico: true })
    expect(await b('definirBackup')({ backupAutomatico: 'sim' })).toMatchObject({ ok: false })
  })

  test('fazerBackupAgora grava na pasta configurada e devolve o arquivo', async () => {
    const pasta = join(dir, 'bk')
    await b('definirBackup')({ pastaBackup: pasta })
    const r = await b('fazerBackupAgora')()
    expect(r.ok).toBe(true)
    expect(r.valor.startsWith(pasta)).toBe(true)
    expect(r.valor).toMatch(/ manual\.db$/)
    expect(existsSync(r.valor)).toBe(true)
  })

  test('sem banco aberto, backup/criar/restaurar devolvem erro claro', async () => {
    const c3 = new Map<string, Fn>()
    registrarBanco({ ...bancoDeps, db: null, estado: { aberto: false, caminho: 'X:\\sumiu.db', motivo: 'inacessivel', mensagem: 'm' } }, (c, fn) => { c3.set(c, fn) })
    for (const n of ['fazerBackupAgora', 'criarBanco', 'restaurarBackup']) {
      expect(await c3.get('sistema:' + n)!()).toMatchObject({ ok: false, erro: 'Banco de dados indisponível' })
    }
  })

  test('abrirPastaBackup cria a pasta e abre', async () => {
    const pasta = join(dir, 'bk2')
    await b('definirBackup')({ pastaBackup: pasta })
    expect(await b('abrirPastaBackup')()).toEqual({ ok: true, valor: undefined })
    expect(existsSync(pasta)).toBe(true)
    expect(aberturas).toEqual(['arq:' + pasta])
  })

  test('escolherPastaBackup devolve a pasta (ou null) sem gravar', async () => {
    pastaEscolhida = join(dir, 'x')
    expect(await b('escolherPastaBackup')()).toEqual({ ok: true, valor: join(dir, 'x') })
    expect(cfg().pastaBackup).toBeNull()
  })

  test('restaurarBackup cancelado no diálogo não toca em nada', async () => {
    expect(await b('restaurarBackup')()).toEqual({ ok: true, valor: false })
    expect(perguntas).toEqual([])
    expect(reinicios).toBe(0)
    expect(existsSync(join(docs, 'Backups JR'))).toBe(false)
  })

  test('restaurarBackup recusado na confirmação não toca em nada', async () => {
    const pasta = join(dir, 'bk'); await b('definirBackup')({ pastaBackup: pasta })
    arquivoBackup = (await b('fazerBackupAgora')()).valor
    resposta = false
    expect(await b('restaurarBackup')()).toEqual({ ok: true, valor: false })
    expect(perguntas).toHaveLength(1)
    expect(readdirSync(pasta)).toHaveLength(1) // nenhum antes-de-restaurar
    expect(reinicios).toBe(0)
  })

  test('restaurarBackup confirmado: texto com a data do arquivo, antes-de-restaurar e reinício', async () => {
    const pasta = join(dir, 'bk'); await b('definirBackup')({ pastaBackup: pasta })
    const bk = join(pasta, 'jr-orcamentos 2026-03-05 0930.db')
    mkdirSync(pasta, { recursive: true })
    copyFileSync(join(dir, 't.db'), bk)
    arquivoBackup = bk
    expect(await b('restaurarBackup')()).toEqual({ ok: true, valor: true })
    expect(perguntas).toEqual(['Isto substitui todos os dados atuais pelos do backup de 05/03/2026 09:30. Feche o programa nos outros computadores antes.'])
    expect(readdirSync(pasta).some((n) => n.endsWith('antes-de-restaurar.db'))).toBe(true)
    expect(reinicios).toBe(1)
  })

  test('restaurarBackup com arquivo inválido: erro, sem confirmar nem reiniciar', async () => {
    const lixo = join(dir, 'lixo.db'); writeFileSync(lixo, 'nada de banco aqui '.repeat(20))
    arquivoBackup = lixo
    expect(await b('restaurarBackup')()).toMatchObject({ ok: false })
    expect(perguntas).toEqual([])
    expect(reinicios).toBe(0)
  })

  test('caminho que não responde (rede): escolherBanco e restaurarBackup dão erro sem ler nem gravar', async () => {
    const lento = join(dir, 'lento.db'); lentos = [lento]
    arquivoBanco = lento
    expect(await b('escolherBanco')()).toMatchObject({ ok: false, erro: expect.stringContaining('Não foi possível acessar') })
    expect(existsSync(join(userData, 'config-local.json'))).toBe(false)
    arquivoBackup = lento
    expect(await b('restaurarBackup')()).toMatchObject({ ok: false })
    expect(perguntas).toEqual([])
    expect(reinicios).toBe(0)
  })

  test('pasta de backup que não responde: infoBanco responde sem último backup; backup agora dá erro', async () => {
    const pasta = join(dir, 'rede'); await b('definirBackup')({ pastaBackup: pasta }); lentos = [pasta]
    expect(await b('infoBanco')()).toMatchObject({ ok: true, valor: { pastaBackup: pasta, ultimoBackup: null } })
    expect(await b('fazerBackupAgora')()).toMatchObject({ ok: false })
    expect(existsSync(pasta)).toBe(false)
  })

  test('estado pode ser uma promessa (banco ainda abrindo)', async () => {
    let liberar!: (e: { aberto: true; caminho: string }) => void
    bancoDeps.estado = new Promise((res) => { liberar = res })
    c2 = new Map(); registrarBanco(bancoDeps, (c, fn) => { c2.set(c, fn) })
    const p = b('estadoBanco')()
    liberar({ aberto: true, caminho: 'Q' })
    expect(await p).toEqual({ ok: true, valor: { aberto: true, caminho: 'Q' } })
  })

  test('bancoAlcancavel confere o arquivo sem reiniciar', async () => {
    expect(await b('bancoAlcancavel')()).toEqual({ ok: true, valor: true })
    lentos = [join(dir, 't.db')]
    expect(await b('bancoAlcancavel')()).toEqual({ ok: true, valor: false })
    expect(reinicios).toBe(0)
  })

  test('tentarDeNovo reinicia', async () => {
    expect(await b('tentarDeNovo')()).toEqual({ ok: true, valor: undefined })
    expect(reinicios).toBe(1)
  })

  test('mensagens de erro do banco', () => {
    expect(mensagemErroBanco('inacessivel', 'X:\\a.db')).toBe('Não foi possível abrir o banco de dados em X:\\a.db. Verifique se o computador onde ele fica está ligado e na rede.')
    expect(mensagemErroBanco('versaoNova', 'a')).toBe('Este banco foi atualizado por uma versão mais nova do JR Orçamentos. Instale a versão nova neste computador.')
    expect(mensagemErroBanco('invalido', 'X:\\a.db')).toBe('O arquivo X:\\a.db não é um banco do JR Orçamentos.')
  })
})
