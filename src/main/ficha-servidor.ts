import { createServer } from 'http'
import type { IncomingMessage, ServerResponse } from 'http'
import type { AddressInfo } from 'net'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { extname, isAbsolute, join, resolve } from 'path'
import { formatarData, formatarOs } from '@shared/orcamento'
import { validarFicha } from '@shared/ficha'
import type { Repositorio } from './db/repositorio'
import { carimbo, dentro, TIPOS_IMAGEM } from './sistema'

export interface Estatico { tipo: string; conteudo: Buffer | string }

export interface DepsFicha {
  repo: Repositorio
  /** Pasta onde fica o banco (os anexos ficam em `<pasta>/anexos`). */
  pastaBanco: string
  /** HTML da página da ficha; cada `{{t}}` vira o token da sessão. */
  pagina: string
  /** Arquivos da página, servidos em `/ficha/<nome>` (fonte, logo, leitor do WhatsApp). */
  estaticos: Record<string, Estatico>
}

export interface ServidorFicha { porta: number; token: string; fechar(): Promise<void> }

const LIMITE_JSON = 1024 * 1024
const LIMITE_IMAGEM = 10 * 1024 * 1024
const EXT_ENVIO: Record<string, string> = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' }
export const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'"

export class ErroHttp extends Error {
  constructor(readonly status: number, mensagem: string) { super(mensagem) }
}

export function lerCorpo(req: IncomingMessage, limite: number): Promise<Buffer> {
  return new Promise((ok, falha) => {
    if (Number(req.headers['content-length'] ?? 0) > limite) { falha(new ErroHttp(413, 'Arquivo grande demais')); req.resume(); return }
    const partes: Buffer[] = []
    let total = 0
    req.on('data', (p: Buffer) => {
      total += p.length
      if (total > limite) { falha(new ErroHttp(413, 'Arquivo grande demais')); req.destroy(); return }
      partes.push(p)
    })
    req.on('end', () => ok(Buffer.concat(partes)))
    req.on('error', falha)
  })
}

export function enviar(res: ServerResponse, status: number, tipo: string, corpo: Buffer | string): void {
  res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': CSP })
  res.end(corpo)
}

export const json = (res: ServerResponse, status: number, v: unknown): void => enviar(res, status, 'application/json; charset=utf-8', JSON.stringify(v))

/** Nome do arquivo enviado, só com caracteres seguros e sem extensão (a extensão vem do tipo da imagem). */
export function nomeSeguro(nome: string | null): string {
  const base = (nome ?? '').split(/[\\/]/).pop() ?? ''
  const limpo = base.replace(/\.[^.]*$/, '').replace(/[^\p{L}\d _-]/gu, '_').trim().slice(0, 80)
  return limpo || 'layout'
}

/** Rotas da ficha (página, API, imagens), sem a checagem de acesso: quem chama já conferiu o token ou o PIN do celular. */
export function criarTratadorFicha(deps: DepsFicha, token: string): (req: IncomingMessage, res: ServerResponse, u: URL) => Promise<void> {
  const base = resolve(deps.pastaBanco)

  const orcamento = (id: string): ReturnType<Repositorio['lerOrcamento']> => {
    try { return deps.repo.lerOrcamento(Number(id)) } catch (e) {
      if (e instanceof Error && e.message === 'Orçamento não encontrado') throw new ErroHttp(404, e.message)
      throw e
    }
  }
  const metodo = (req: IncomingMessage, ...aceitos: string[]): void => {
    if (!aceitos.includes(req.method ?? '')) throw new ErroHttp(405, 'Método não permitido')
  }

  return async function tratar(req: IncomingMessage, res: ServerResponse, u: URL): Promise<void> {
    const p = u.pathname
    let m: RegExpExecArray | null

    if ((m = /^\/ficha\/(\d+)$/.exec(p))) {
      metodo(req, 'GET')
      orcamento(m[1])
      return enviar(res, 200, 'text/html; charset=utf-8', deps.pagina.replaceAll('{{t}}', token))
    }

    if ((m = /^\/ficha\/([\w.-]+)$/.exec(p)) && Object.hasOwn(deps.estaticos, m[1])) {
      metodo(req, 'GET')
      const e = deps.estaticos[m[1]]
      return enviar(res, 200, e.tipo, e.conteudo)
    }

    if ((m = /^\/api\/ficha\/(\d+)$/.exec(p))) {
      metodo(req, 'GET', 'PUT')
      const o = orcamento(m[1])
      if (req.method === 'PUT') {
        let dados: unknown
        try { dados = JSON.parse((await lerCorpo(req, LIMITE_JSON)).toString('utf8')) } catch (e) {
          if (e instanceof ErroHttp) throw e
          throw new ErroHttp(400, 'Ficha inválida: não é JSON')
        }
        let ficha
        try { ficha = validarFicha(dados) } catch (e) { throw new ErroHttp(400, (e as Error).message) }
        deps.repo.salvarFicha(o.id as number, ficha)
        return json(res, 200, { ok: true })
      }
      const anexo = o.anexo && TIPOS_IMAGEM[extname(o.anexo).toLowerCase()] ? o.anexo : null
      return json(res, 200, {
        cabecalho: {
          os: formatarOs(o.os as number), data: formatarData(o.data), cliente: o.cliente.nome,
          telefone: o.cliente.telefone, atendente: o.atendente, prazo: o.prazo,
        },
        ficha: deps.repo.lerFicha(o.id as number),
        anexoOrcamento: anexo,
      })
    }

    if ((m = /^\/api\/ficha\/(\d+)\/imagem$/.exec(p))) {
      metodo(req, 'POST')
      orcamento(m[1])
      const ext = EXT_ENVIO[(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()]
      if (!ext) throw new ErroHttp(415, 'Use uma imagem PNG, JPG ou WEBP')
      const corpo = await lerCorpo(req, LIMITE_IMAGEM)
      if (corpo.length === 0) throw new ErroHttp(400, 'Imagem vazia')
      const pasta = join(base, 'anexos')
      mkdirSync(pasta, { recursive: true })
      const final = `${carimbo(new Date())}-${nomeSeguro(u.searchParams.get('nome'))}${ext}`
      writeFileSync(join(pasta, final), corpo)
      return json(res, 200, { caminho: `anexos/${final}` })
    }

    if (p === '/anexo') {
      metodo(req, 'GET')
      const c = u.searchParams.get('c')
      if (!c || isAbsolute(c)) throw new ErroHttp(400, 'Caminho inválido')
      const alvo = resolve(base, c)
      if (!dentro(join(base, 'anexos'), alvo)) throw new ErroHttp(403, 'Só é possível ler anexos')
      const tipo = TIPOS_IMAGEM[extname(alvo).toLowerCase()]
      if (!tipo || !existsSync(alvo)) throw new ErroHttp(404, 'Imagem não encontrada')
      return enviar(res, 200, tipo, readFileSync(alvo))
    }

    throw new ErroHttp(404, 'Não encontrado')
  }
}

/** Erro da rota vira resposta JSON com o status certo. */
export function responderErro(res: ServerResponse, e: unknown): void {
  if (res.headersSent) { res.destroy(); return }
  if (e instanceof ErroHttp) json(res, e.status, { erro: e.message })
  else json(res, 500, { erro: e instanceof Error ? e.message : String(e) })
}

/** Servidor da ficha de camisetas: só em 127.0.0.1, porta livre, e todo pedido precisa do token da sessão. */
export function iniciarServidorFicha(deps: DepsFicha): Promise<ServidorFicha> {
  const token = randomUUID()
  const tratar = criarTratadorFicha(deps, token)
  const servidor = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://127.0.0.1')
    const feito = u.searchParams.get('t') !== token ? Promise.reject(new ErroHttp(403, 'Acesso negado')) : tratar(req, res, u)
    feito.catch((e: unknown) => responderErro(res, e))
  })

  return new Promise((ok, falha) => {
    servidor.once('error', falha)
    servidor.listen(0, '127.0.0.1', () => {
      ok({
        porta: (servidor.address() as AddressInfo).port,
        token,
        fechar: () => new Promise((fim) => { servidor.closeAllConnections(); servidor.close(() => fim()) }),
      })
    })
  })
}
