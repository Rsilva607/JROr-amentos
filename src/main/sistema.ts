import { copyFileSync, mkdirSync, writeFileSync } from 'fs'
import { basename, isAbsolute, join, relative, resolve } from 'path'
import { nomeArquivoPdf } from '@shared/orcamento'
import type { Repositorio } from './db/repositorio'
import type { Handle } from './ipc'

export interface DepsSistema {
  pastaBanco: string
  repo: Repositorio
  gerarPdf(orcamentoId: number): Promise<Buffer>
  perguntarOndeSalvar(nomeSugerido: string): Promise<string | null>
  escolherArquivo(): Promise<string | null>
  abrirUrl(url: string): Promise<void>
  abrirCaminho(caminho: string): Promise<void>
}

const dois = (n: number): string => String(n).padStart(2, '0')

function carimbo(d: Date): string {
  return `${d.getFullYear()}${dois(d.getMonth() + 1)}${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}${dois(d.getSeconds())}`
}

/** Caminho de rede (UNC): abrir fora da pasta do banco pode vazar credenciais NTLM. */
const rede = (c: string): boolean => /^[\\/]{2}/.test(c)

/** Dentro da pasta do banco (sem sair com `..`)? */
function dentro(base: string, alvo: string): boolean {
  const r = relative(base, alvo)
  return r !== '' && !r.startsWith('..') && !isAbsolute(r)
}

/** Registra os canais `sistema:<método>` (o `pdfPronto` é tratado à parte, por ipcMain.on). */
export function registrarSistema(deps: DepsSistema, handle: Handle): void {
  handle('sistema:salvarPdfCliente', (orcamentoId: number) =>
    tentar(async () => {
      const nome = nomeArquivoPdf(deps.repo.lerOrcamento(orcamentoId))
      const destino = await deps.perguntarOndeSalvar(nome)
      if (destino === null) return null
      const pdf = await deps.gerarPdf(orcamentoId)
      writeFileSync(destino, pdf)
      return destino
    }))

  handle('sistema:abrirWhatsapp', (url: unknown) =>
    tentar(async () => {
      let u: URL | null = null
      try { u = typeof url === 'string' ? new URL(url) : null } catch { u = null }
      if (!u || u.protocol !== 'https:' || u.hostname !== 'wa.me' || u.username || u.password || u.port !== '') {
        throw new Error('Endereço do WhatsApp inválido')
      }
      await deps.abrirUrl(u.href)
    }))

  handle('sistema:escolherAnexo', () =>
    tentar(async () => {
      const origem = await deps.escolherArquivo()
      if (origem === null) return null
      const pasta = join(deps.pastaBanco, 'anexos')
      mkdirSync(pasta, { recursive: true })
      const nome = basename(origem.replace(/[\/]+/g, '/')).replace(/[\/]/g, '_')
      const final = `${carimbo(new Date())}-${nome}`
      copyFileSync(origem, join(pasta, final))
      return `anexos/${final}`
    }))

  handle('sistema:abrirArquivo', (caminho: unknown) =>
    tentar(async () => {
      if (typeof caminho !== 'string' || caminho === '') throw new Error('Caminho inválido')
      const base = resolve(deps.pastaBanco)
      const alvo = isAbsolute(caminho) ? resolve(caminho) : resolve(base, caminho)
      const permitido = dentro(base, alvo) || (isAbsolute(caminho) && !rede(caminho) && /\.pdf$/i.test(alvo))
      if (!permitido) throw new Error('Caminho fora da pasta do banco')
      await deps.abrirCaminho(alvo)
    }))
}

async function tentar<T>(fn: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; erro: string }> {
  try {
    return { ok: true, valor: await fn() }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) }
  }
}
