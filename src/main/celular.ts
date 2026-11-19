import { createServer } from 'http'
import type { IncomingMessage, Server, ServerResponse } from 'http'
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { networkInterfaces } from 'os'
import { extname, isAbsolute, join, resolve } from 'path'
import { ehOs, formatarOs, nomeArquivoPdf } from '@shared/orcamento'
import { csvRelatorio, montarRelatorio } from '@shared/relatorios'
import type { Repositorio } from './db/repositorio'
import { rotaApp, rotaAppPost } from './app-api'
import { criarTratadorFicha, enviar, ErroHttp, json, lerCorpo, nomeSeguro, responderErro } from './ficha-servidor'
import type { DepsFicha } from './ficha-servidor'
import type { Handle } from './ipc'
import { gravarConfigLocal, lerConfigLocal } from './local'
import type { ConfigCelular } from './local'
import { carimbo, dentro, periodoValido, sufixoPeriodo, TIPOS_IMAGEM } from './sistema'

/** Porta fixa: o endereço que o celular guarda não muda entre uma abertura e outra do programa. */
export const PORTA_CELULAR = 8130

export interface DepsCelular {
  userData: string
  repo: Repositorio
  pastaBanco: string
  /** Pasta com o index.html e os assets do renderer já compilados. */
  pastaRenderer: string
  /** Script que faz o papel do preload no navegador do celular (window.api e window.sistema por HTTP). */
  ponte: string
  /** Página do PIN. */
  paginaEntrar: string
  ficha: Omit<DepsFicha, 'repo' | 'pastaBanco'>
  /** Canais já registrados para a janela do PC; o celular chama os mesmos. */
  canal(nome: string): ((...a: unknown[]) => unknown) | undefined
  gerarPdf(hash: string): Promise<Buffer>
  /** Só para os testes. */
  porta?: number
  host?: string
}

import type { InfoCelular } from '@shared/api'
export type { InfoCelular }

const COOKIE = 'jr_cel'
const LIMITE_ANEXO = 25 * 1024 * 1024
/** Só arquivos de arte, imagem e escritório: nada que o Windows execute ao abrir. */
const EXT_ANEXO = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.heic', '.pdf', '.cdr', '.ai', '.psd', '.eps', '.doc', '.docx', '.xls', '.xlsx', '.txt'])
const TIPOS_ESTATICO: Record<string, string> = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' }

const sha = (t: string): string => createHash('sha256').update(t).digest('hex')

export function hashPin(pin: string): string {
  const sal = randomBytes(16).toString('hex')
  return `${sal}:${scryptSync(pin, sal, 32).toString('hex')}`
}

export function confere(pin: string, guardado: string): boolean {
  const [sal, hash] = guardado.split(':')
  const a = Buffer.from(hash, 'hex'), b = scryptSync(pin, sal, 32)
  return a.length === b.length && timingSafeEqual(a, b)
}

function cookie(req: IncomingMessage): string | null {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`).exec(req.headers.cookie ?? '')
  return m ? m[1] : null
}

/** Só aceita o endereço pelo IP (ou localhost): um site de fora que aponte um nome para este PC não passa. */
function hostValido(h: string | undefined): boolean {
  return !!h && /^(\d{1,3}(\.\d{1,3}){3}|localhost|\[[0-9a-f:]+\])(:\d+)?$/i.test(h)
}

export function enderecosDaRede(porta: number): string[] {
  return Object.values(networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i!.address}:${porta}`)
}

function anexoNoBanco(base: string, c: string | null): string {
  if (!c || isAbsolute(c)) throw new ErroHttp(400, 'Caminho inválido')
  const alvo = resolve(base, c)
  if (!dentro(join(base, 'anexos'), alvo)) throw new ErroHttp(403, 'Só é possível abrir anexos')
  if (!existsSync(alvo)) throw new ErroHttp(404, 'Arquivo não encontrado')
  return alvo
}

function baixar(res: ServerResponse, tipo: string, nome: string, corpo: Buffer | string): void {
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`)
  enviar(res, 200, tipo, corpo)
}

/** Servidor do celular: as mesmas telas do programa, pelo Wi-Fi da loja, liberadas por PIN. */
export function iniciarServidorCelular(deps: DepsCelular): Promise<Server> {
  const base = resolve(deps.pastaBanco)
  const sessoes = new Set(lerConfigLocal(deps.userData).celular?.sessoes ?? [])
  const ficha = criarTratadorFicha({ ...deps.ficha, repo: deps.repo, pastaBanco: deps.pastaBanco }, '')
  const indice = readFileSync(join(deps.pastaRenderer, 'index.html'), 'utf8')
    .replace('<script', '<meta name="theme-color" content="#f4f3f0" /><meta name="apple-mobile-web-app-capable" content="yes" /><script src="./ponte.js"></script><script')
  let falhas = 0, bloqueadoAte = 0, espera = 60_000

  async function entrar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (Date.now() < bloqueadoAte) throw new ErroHttp(429, 'Muitas tentativas. Espere um pouco e tente de novo.')
    let pin = ''
    try { pin = String((JSON.parse((await lerCorpo(req, 1024)).toString('utf8')) as { pin?: unknown }).pin ?? '') } catch { /* PIN vazio: não confere */ }
    const c = lerConfigLocal(deps.userData)
    if (!c.celular?.pin || !confere(pin, c.celular.pin)) {
      // a cada 5 erros a espera dobra (1 min, 2, 4... até 1 h): adivinhar o PIN fica inviável
      if (++falhas >= 5) { falhas = 0; bloqueadoAte = Date.now() + espera; espera = Math.min(espera * 2, 3_600_000) }
      throw new ErroHttp(401, 'PIN errado')
    }
    falhas = 0; espera = 60_000
    const token = randomBytes(32).toString('hex')
    sessoes.add(sha(token))
    const atual = lerConfigLocal(deps.userData)
    const segredo = atual.celular?.segredo ?? randomBytes(32).toString('hex')
    gravarConfigLocal(deps.userData, { ...atual, celular: { ...(atual.celular as ConfigCelular), sessoes: [...sessoes].slice(-20), segredo } })
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`)
    json(res, 200, { ok: true, segredo })
  }

  async function tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!hostValido(req.headers.host)) throw new ErroHttp(403, 'Acesso negado')
    const u = new URL(req.url ?? '/', 'http://celular')
    const p = u.pathname
    if (p === '/ola') { // o app do celular procura o PC na rede por aqui; com ?n= prova que é o PC pareado (HMAC do segredo)
      const n = u.searchParams.get('n'), segredo = lerConfigLocal(deps.userData).celular?.segredo
      // a prova inclui o IP em que o pedido chegou: um PC falso que repasse a pergunta para cá recebe a prova do IP errado
      const ip = (req.socket.localAddress ?? '').replace(/^::ffff:/, '')
      const prova = n && segredo && /^[0-9a-f]{32}$/.test(n) ? ' ' + createHmac('sha256', segredo).update(`${n}|${ip}`).digest('hex') : ''
      return enviar(res, 200, 'text/plain; charset=utf-8', 'jr-orcamentos' + prova)
    }
    if (p === '/entrar') return enviar(res, 200, 'text/html; charset=utf-8', deps.paginaEntrar)
    if (p === '/api/entrar' && req.method === 'POST') return entrar(req, res)

    const t = cookie(req)
    if (!t || !sessoes.has(sha(t))) {
      if (req.method === 'GET' && !p.startsWith('/api/')) { res.writeHead(302, { Location: '/entrar' }); res.end(); return }
      throw new ErroHttp(401, 'Digite o PIN de novo')
    }

    if (p === '/' && req.method === 'GET') return enviar(res, 200, 'text/html; charset=utf-8', indice)
    if (p === '/ponte.js') return enviar(res, 200, 'text/javascript; charset=utf-8', deps.ponte)
    let m: RegExpExecArray | null
    if ((m = /^\/assets\/([\w.-]+)$/.exec(p)) && TIPOS_ESTATICO[extname(m[1])]) {
      const arq = join(deps.pastaRenderer, 'assets', m[1])
      if (!existsSync(arq)) throw new ErroHttp(404, 'Não encontrado')
      return enviar(res, 200, TIPOS_ESTATICO[extname(m[1])], readFileSync(arq))
    }

    if ((m = /^\/api\/canal\/([\w:]+)$/.exec(p)) && req.method === 'POST') {
      const nome = m[1]
      const fn = (nome.startsWith('repo:') || nome === 'motor:calcularItem' || nome === 'sistema:lerAnexoImagem') ? deps.canal(nome) : undefined
      if (!fn) throw new ErroHttp(404, 'Não encontrado')
      // Só JSON: um formulário de outro site não consegue mandar este tipo sem o navegador perguntar antes.
      if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new ErroHttp(415, 'Use JSON')
      let args: unknown
      try { args = JSON.parse((await lerCorpo(req, 5 * 1024 * 1024)).toString('utf8')) } catch { throw new ErroHttp(400, 'Pedido inválido') }
      if (!Array.isArray(args)) throw new ErroHttp(400, 'Pedido inválido')
      return json(res, 200, await fn(...args))
    }

    if (p.startsWith('/api/app/') && req.method === 'POST') {
      if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new ErroHttp(415, 'Use JSON')
      let corpo: unknown
      try { corpo = JSON.parse((await lerCorpo(req, 5 * 1024 * 1024)).toString('utf8')) } catch { throw new ErroHttp(400, 'Pedido inválido') }
      const dados = rotaAppPost(deps.repo, p, corpo)
      if (dados === undefined) throw new ErroHttp(404, 'Não encontrado')
      return json(res, 200, dados)
    }

    if (p.startsWith('/api/app/') && req.method === 'GET') {
      let dados: unknown
      try { dados = rotaApp(deps.repo, p, u) } catch (e) {
        if (e instanceof Error && /não encontrad/i.test(e.message)) throw new ErroHttp(404, e.message)
        throw e
      }
      if (dados === undefined) throw new ErroHttp(404, 'Não encontrado')
      return json(res, 200, dados)
    }

    if (p === '/api/pdf' && req.method === 'GET') {
      const tipo = u.searchParams.get('tipo')
      if (tipo === 'cliente' || tipo === 'interno') {
        const id = Number(u.searchParams.get('id'))
        const o = deps.repo.lerOrcamento(id)
        const nome = tipo === 'cliente' ? nomeArquivoPdf(o) : `${ehOs(o.status) ? 'OS' : 'Orçamento'} ${formatarOs(o.os as number)} - interno.pdf`
        return baixar(res, 'application/pdf', nome, await deps.gerarPdf(`pdf-${tipo}=${id}`))
      }
      let per
      try { per = periodoValido({ de: u.searchParams.get('de'), ate: u.searchParams.get('ate') }) } catch { throw new ErroHttp(400, 'Período inválido') }
      const suf = sufixoPeriodo(per)
      if (tipo === 'mes') return baixar(res, 'application/pdf', `Controle JR ${suf}.pdf`, await deps.gerarPdf(`pdf-mes=${per.de},${per.ate}`))
      if (tipo === 'relatorio') return baixar(res, 'application/pdf', `Relatório JR ${suf}.pdf`, await deps.gerarPdf(`pdf-relatorio=${per.de},${per.ate}`))
      if (tipo === 'csv') return baixar(res, 'text/csv; charset=utf-8', `Relatório JR ${suf}.csv`, csvRelatorio(montarRelatorio(deps.repo.dadosRelatorio(per))))
      throw new ErroHttp(400, 'Tipo inválido')
    }

    if (p === '/api/anexo' && req.method === 'POST') {
      const original = u.searchParams.get('nome') ?? ''
      const ext = extname(original).toLowerCase()
      if (!EXT_ANEXO.has(ext)) throw new ErroHttp(415, 'Tipo de arquivo não aceito (use imagem, PDF ou arquivo de arte)')
      const corpo = await lerCorpo(req, LIMITE_ANEXO)
      if (corpo.length === 0) throw new ErroHttp(400, 'Arquivo vazio')
      mkdirSync(join(base, 'anexos'), { recursive: true })
      const final = `${carimbo(new Date())}-${nomeSeguro(original)}${ext}`
      writeFileSync(join(base, 'anexos', final), corpo)
      return json(res, 200, { caminho: `anexos/${final}` })
    }

    if (p === '/arquivo' && req.method === 'GET') {
      const alvo = anexoNoBanco(base, u.searchParams.get('c'))
      const ext = extname(alvo).toLowerCase()
      const tipo = TIPOS_IMAGEM[ext] ?? (ext === '.pdf' ? 'application/pdf' : null)
      if (tipo) return enviar(res, 200, tipo, readFileSync(alvo))
      return baixar(res, 'application/octet-stream', alvo.split(/[\\/]/).pop() ?? 'anexo', readFileSync(alvo)) // outros tipos: só baixa, nunca abre como página
    }

    if (p.startsWith('/ficha/') || p.startsWith('/api/ficha/') || p === '/anexo') return ficha(req, res, u)
    throw new ErroHttp(404, 'Não encontrado')
  }

  const servidor = createServer((req, res) => { tratar(req, res).catch((e: unknown) => responderErro(res, e)) })
  return new Promise((ok, falha) => {
    servidor.once('error', (e: NodeJS.ErrnoException) => falha(e.code === 'EADDRINUSE' ? new Error(`A porta ${deps.porta ?? PORTA_CELULAR} já está em uso neste computador (o programa está aberto em outra conta?)`) : e))
    servidor.listen(deps.porta ?? PORTA_CELULAR, deps.host ?? '0.0.0.0', () => ok(servidor))
  })
}

/** Liga, desliga e informa o acesso pelo celular conforme a configuração deste computador. */
export function criarCelular(deps: DepsCelular): { aplicar(): Promise<void>; info(): InfoCelular; fechar(): Promise<void> } {
  let servidor: Server | null = null
  let erro: string | null = null
  const fechar = async (): Promise<void> => {
    const s = servidor
    servidor = null
    if (s) await new Promise<void>((fim) => { s.closeAllConnections(); s.close(() => fim()) })
  }
  return {
    async aplicar() {
      await fechar()
      erro = null
      const c = lerConfigLocal(deps.userData).celular
      if (!c?.ligado || !c.pin) return
      try { servidor = await iniciarServidorCelular(deps) } catch (e) { erro = e instanceof Error ? e.message : String(e) }
    },
    info() {
      const c = lerConfigLocal(deps.userData).celular
      return { ligado: !!c?.ligado, temPin: !!c?.pin, enderecos: servidor ? enderecosDaRede(deps.porta ?? PORTA_CELULAR) : [], erro }
    },
    fechar,
  }
}

/** Canais da seção "Celular" em Configurações (só na janela do PC). */
export function registrarCelular(celular: ReturnType<typeof criarCelular>, userData: string, handle: Handle): void {
  const tentar = async <T>(fn: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; erro: string }> => {
    try { return { ok: true, valor: await fn() } } catch (e) { return { ok: false, erro: e instanceof Error ? e.message : String(e) } }
  }
  handle('sistema:infoCelular', () => tentar(async () => celular.info()))
  handle('sistema:definirCelular', (c: unknown) =>
    tentar(async () => {
      const o = (c ?? {}) as { ligado?: unknown; pin?: unknown }
      if (o.pin !== undefined && (typeof o.pin !== 'string' || !/^\d{4,8}$/.test(o.pin))) throw new Error('O PIN precisa ter de 4 a 8 números')
      if (o.ligado !== undefined && typeof o.ligado !== 'boolean') throw new Error('Opção inválida')
      const atual = lerConfigLocal(userData)
      const cel: ConfigCelular = atual.celular ?? { ligado: false, pin: null, sessoes: [] }
      // PIN novo: os celulares já liberados precisam do novo PIN e o segredo de pareamento é refeito
      const novo: ConfigCelular = o.pin !== undefined ? { ligado: cel.ligado, pin: hashPin(o.pin as string), sessoes: [] } : { ...cel }
      if (o.ligado !== undefined) novo.ligado = o.ligado as boolean
      if (!novo.ligado) { novo.sessoes = []; delete novo.segredo } // desligou: os celulares precisam parear de novo
      if (novo.ligado && !novo.pin) throw new Error('Defina um PIN antes de ligar')
      gravarConfigLocal(userData, { ...atual, celular: novo })
      await celular.aplicar()
      return celular.info()
    }))
}
