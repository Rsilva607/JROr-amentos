import { createHmac } from 'crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { request } from 'http'
import type { Server } from 'http'
import type { AddressInfo } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { registrarIpc } from '../src/main/ipc'
import { criarCelular, hashPin, iniciarServidorCelular, registrarCelular } from '../src/main/celular'
import type { DepsCelular } from '../src/main/celular'
import { gravarConfigLocal, lerConfigLocal } from '../src/main/local'

type Fn = (...a: any[]) => any // eslint-disable-line @typescript-eslint/no-explicit-any
let dir: string
let db: Database.Database
let deps: DepsCelular
let s: Server
let base: string

function config(pin: string | null, ligado = true): void {
  gravarConfigLocal(dir, { caminhoBanco: null, pastaBackup: null, backupAutomatico: false, celular: { ligado, pin: pin ? hashPin(pin) : null, sessoes: [] } })
}
async function subir(): Promise<void> {
  s = await iniciarServidorCelular(deps)
  base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`
}
const fechar = (): Promise<void> => new Promise((fim) => { s.closeAllConnections(); s.close(() => fim()) })
async function entrar(pin = '1234'): Promise<string> {
  const r = await fetch(base + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })
  expect(r.status).toBe(200)
  return /jr_cel=([0-9a-f]+)/.exec(r.headers.get('set-cookie') ?? '')![0]
}
const canal = (c: string, nome: string, args: unknown[] = [], tipo = 'application/json'): Promise<Response> =>
  fetch(`${base}/api/canal/${nome}`, { method: 'POST', headers: { 'Content-Type': tipo, Cookie: c }, body: JSON.stringify(args) })

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'jr-cel-'))
  db = abrirBanco(join(dir, 't.db'), { criar: true })
  const repo = new Repositorio(db)
  const canais = new Map<string, Fn>()
  registrarIpc(repo, (n, fn) => { canais.set(n, fn) })
  canais.set('sistema:restaurarBackup', () => ({ ok: true, valor: true }))
  mkdirSync(join(dir, 'renderer', 'assets'), { recursive: true })
  writeFileSync(join(dir, 'renderer', 'index.html'), '<html><head><script type="module" src="./assets/app.js"></script></head></html>')
  writeFileSync(join(dir, 'renderer', 'assets', 'app.js'), 'app()')
  deps = {
    userData: dir, repo, pastaBanco: dir, pastaRenderer: join(dir, 'renderer'), ponte: 'ponte()', paginaEntrar: '<p>PIN</p>',
    ficha: { pagina: 'ficha', estaticos: {} }, canal: (n) => canais.get(n), gerarPdf: async (h) => Buffer.from('%PDF ' + h),
    porta: 0, host: '127.0.0.1',
  }
  config('1234')
  await subir()
})
afterEach(async () => { await fechar(); db.close(); rmSync(dir, { recursive: true, force: true }) })

describe('servidor do celular', () => {
  test('sem PIN: página manda para /entrar e a API recusa', async () => {
    const r = await fetch(base + '/', { redirect: 'manual' })
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('/entrar')
    expect(await (await fetch(base + '/entrar')).text()).toBe('<p>PIN</p>')
    expect((await canal('', 'repo:listarOrcamentos')).status).toBe(401)
    expect((await canal('jr_cel=' + 'a'.repeat(64), 'repo:listarOrcamentos')).status).toBe(401)
  })

  test('o 1º PIN entrega o segredo e /ola prova com HMAC dele', async () => {
    const r = await fetch(base + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) })
    const { segredo } = await r.json()
    expect(segredo).toMatch(/^[0-9a-f]{64}$/)
    const n = 'ab'.repeat(16)
    const prova = createHmac('sha256', segredo).update(`${n}|127.0.0.1`).digest('hex')
    expect(await (await fetch(base + '/ola?n=' + n)).text()).toBe('jr-orcamentos ' + prova)
    expect(await (await fetch(base + '/ola')).text()).toBe('jr-orcamentos')
  })

  test('PIN errado: 401; depois de 5 erros, espera', async () => {
    const tenta = (pin: string): Promise<Response> => fetch(base + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })
    for (let i = 0; i < 5; i++) expect((await tenta('0000')).status).toBe(401)
    expect((await tenta('1234')).status).toBe(429)
  })

  test('com PIN: página com a ponte, assets e os canais do programa', async () => {
    const c = await entrar()
    const html = await (await fetch(base + '/', { headers: { Cookie: c } })).text()
    expect(html).toContain('<script src="./ponte.js"></script><script type="module"')
    expect(await (await fetch(base + '/ponte.js', { headers: { Cookie: c } })).text()).toBe('ponte()')
    expect(await (await fetch(base + '/assets/app.js', { headers: { Cookie: c } })).text()).toBe('app()')
    const r = await (await canal(c, 'repo:listarOrcamentos')).json()
    expect(r).toEqual({ ok: true, valor: [] })
  })

  test('telas do app: início e lista prontos, orçamento inexistente 404', async () => {
    const c = await entrar()
    const ini = await (await fetch(base + '/api/app/inicio', { headers: { Cookie: c } })).json()
    expect(ini.numeros.aguardando).toBe(0)
    expect(ini.parados).toEqual([])
    const l = await (await fetch(base + '/api/app/orcamentos', { headers: { Cookie: c } })).json()
    expect(l).toEqual({ lista: [], contagem: { aguardando: 0, producao: 0, entregue: 0, cancelado: 0 } })
    expect((await fetch(base + '/api/app/orcamento/999', { headers: { Cookie: c } })).status).toBe(404)
    expect((await fetch(base + '/api/app/inicio')).status).toBe(401)
  })

  test('cadastros e configurações para consultar: listas, detalhe e nada do PIN', async () => {
    const c = await entrar()
    const get = async (p: string) => fetch(base + p, { headers: { Cookie: c } })
    const cad = await (await get('/api/app/cadastros')).json()
    expect(cad.produtos.length).toBeGreaterThan(0)
    expect(cad.materiais.length).toBeGreaterThan(0)
    const prod = await (await get('/api/app/cadastro/produto/' + cad.produtos[0].id)).json()
    expect(prod.nome).toBe(cad.produtos[0].nome)
    expect(Array.isArray(prod.componentes)).toBe(true)
    const mat = await (await get('/api/app/cadastro/material/' + cad.materiais[0].id)).json()
    expect(mat.nome).toBe(cad.materiais[0].nome)
    expect((await get('/api/app/cadastro/produto/99999')).status).toBe(404)
    const cfg = await (await get('/api/app/configuracoes')).json()
    expect(cfg.valorMinimo).toMatch(/^R\$/)
    expect(JSON.stringify(cfg)).not.toMatch(/pin|sessoes|segredo/i)
  })

  test('relatório do mês pelo app: 6 meses no gráfico, mês inválido 404', async () => {
    const c = await entrar()
    const r = await (await fetch(base + '/api/app/relatorio?mes=2026-03', { headers: { Cookie: c } })).json()
    expect(r.rotulo).toMatch(/2026/)
    expect(r.de).toBe('2026-03-01')
    expect(r.mesAnterior).toBe('2026-02')
    expect(r.historico).toHaveLength(6)
    expect(r.historico[5].mes).toBe('mar')
    expect(r.faturamento).toMatch(/^R\$/)
    expect((await fetch(base + '/api/app/relatorio?mes=2026-13', { headers: { Cookie: c } })).status).toBe(404)
  })

  test('montar orçamento pelo app: novo, catálogo, produto, calcular, prévia e salvar', async () => {
    const c = await entrar()
    const get = async (p: string) => (await fetch(base + p, { headers: { Cookie: c } })).json()
    const post = async (p: string, b: unknown) => (await fetch(base + p, { method: 'POST', headers: { Cookie: c, 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json()
    const novo = await get('/api/app/novo')
    expect(novo.orcamento.id).toBeNull()
    const cat = await get('/api/app/catalogo')
    const prod = await get('/api/app/produto/' + cat.produtos.find((p: { id: number }) => p.id).id)
    let entrada = prod.entrada
    if (prod.ehLote) entrada = { ...entrada, loteQtd: prod.lotes[0].qtd, quantidade: prod.lotes[0].qtd }
    if (prod.pedeMedida) entrada = { ...entrada, larguraCm: 10, alturaCm: 10 }
    const calc = await post('/api/app/calcular', { entrada })
    expect(calc.item).not.toBeNull()
    expect(calc.totalTexto).toMatch(/^R\$/)
    expect(calc.divisao.material).toMatch(/^R\$/)
    if (prod.pedeMedida) expect(calc.porM2Texto).toMatch(/^R\$/)
    const o = { ...novo.orcamento, cliente: { ...novo.orcamento.cliente, nome: 'Cliente do celular' }, atendente: 'Ana', itens: [calc.item] }
    const previa = await post('/api/app/previa', { orcamento: o })
    expect(previa.resumo.total).toMatch(/^R\$/)
    const salvo = await (await canal(c, 'repo:salvarOrcamento', [{ ...o, prazo: previa.prazo, entradaPct: previa.entradaPct }])).json()
    expect(salvo.ok).toBe(true)
    const ed = await get('/api/app/editar/' + salvo.valor.id)
    expect(ed.orcamento.itens).toHaveLength(1)
    expect((await fetch(base + '/api/app/previa', { method: 'POST', headers: { Cookie: c }, body: '{}' })).status).toBe(415)
  })

  test('só os canais liberados e só JSON', async () => {
    const c = await entrar()
    expect((await canal(c, 'sistema:restaurarBackup')).status).toBe(404)
    expect((await canal(c, 'repo:naoExiste')).status).toBe(404)
    expect((await canal(c, 'repo:listarOrcamentos', [], 'text/plain')).status).toBe(415)
  })

  test('o celular continua liberado depois que o programa reabre', async () => {
    const c = await entrar()
    await fechar(); await subir()
    expect((await canal(c, 'repo:listarOrcamentos')).status).toBe(200)
  })

  test('endereço por nome (DNS de outro site) é recusado', async () => {
    const status = await new Promise<number>((ok) => {
      const req = request(base + '/entrar', { headers: { Host: 'site-malicioso.com' } }, (res) => { res.resume(); ok(res.statusCode!) })
      req.end()
    })
    expect(status).toBe(403)
  })

  test('anexo: envia, abre, e nada fora da pasta de anexos', async () => {
    const c = await entrar()
    const r = await fetch(base + '/api/anexo?nome=' + encodeURIComponent('arte final.pdf'), { method: 'POST', headers: { Cookie: c }, body: 'conteudo' })
    const { caminho } = await r.json()
    expect(caminho).toMatch(/^anexos\/\d{8}-\d{6}-arte final\.pdf$/)
    const a = await fetch(base + '/arquivo?c=' + encodeURIComponent(caminho), { headers: { Cookie: c } })
    expect(a.headers.get('content-type')).toBe('application/pdf')
    expect(await a.text()).toBe('conteudo')
    expect((await fetch(base + '/arquivo?c=' + encodeURIComponent('anexos/../t.db'), { headers: { Cookie: c } })).status).toBe(403)
    expect((await fetch(base + '/api/anexo?nome=virus.exe', { method: 'POST', headers: { Cookie: c }, body: 'MZ' })).status).toBe(415)
  })

  test('PDF do mês baixa com o nome do arquivo', async () => {
    const c = await entrar()
    const r = await fetch(base + '/api/pdf?tipo=mes&de=2026-11-01&ate=2026-11-30', { headers: { Cookie: c } })
    expect(r.headers.get('content-disposition')).toBe(`attachment; filename*=UTF-8''${encodeURIComponent('Controle JR 2026-11.pdf')}`)
    expect(await r.text()).toBe('%PDF pdf-mes=2026-11-01,2026-11-30')
    expect((await fetch(base + '/api/pdf?tipo=mes&de=2026-13-01&ate=2026-11-30', { headers: { Cookie: c } })).status).toBe(400)
  })
})

describe('configuração do celular', () => {
  test('ligar exige PIN; trocar o PIN desliga os celulares já liberados', async () => {
    await fechar()
    config(null, false)
    const canais = new Map<string, Fn>()
    const cel = criarCelular(deps)
    registrarCelular(cel, dir, (n, fn) => { canais.set(n, fn) })
    const def = (c: unknown): Promise<{ ok: boolean; erro?: string }> => canais.get('sistema:definirCelular')!(c)
    expect((await def({ ligado: true })).erro).toBe('Defina um PIN antes de ligar')
    expect((await def({ pin: '12' })).erro).toBe('O PIN precisa ter de 4 a 8 números')
    expect((await def({ pin: '4321', ligado: true })).ok).toBe(true)
    const info = cel.info()
    expect(info.ligado && info.temPin && info.erro === null).toBe(true)
    gravarConfigLocal(dir, { ...lerConfigLocal(dir), celular: { ...lerConfigLocal(dir).celular!, sessoes: ['b'.repeat(64)] } })
    await def({ pin: '9999' })
    expect(lerConfigLocal(dir).celular!.sessoes).toEqual([])
    gravarConfigLocal(dir, { ...lerConfigLocal(dir), celular: { ...lerConfigLocal(dir).celular!, sessoes: ['c'.repeat(64)] } })
    await def({ ligado: false })
    expect(lerConfigLocal(dir).celular!.sessoes).toEqual([])
    await cel.fechar()
    await subir() // o afterEach fecha este
  })
})
