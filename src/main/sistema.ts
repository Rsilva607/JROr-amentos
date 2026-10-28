import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'fs'
import { basename, isAbsolute, join, relative, resolve } from 'path'
import type Database from 'better-sqlite3'
import type { EstadoBanco } from '@shared/api'
import { nomeArquivoPdf } from '@shared/orcamento'
import { criarBancoNovo, fazerBackup, restaurar, ultimoBackup, validarBancoDoPrograma } from './backup'
import type { MotivoErroBanco } from './db/abrir'
import type { Repositorio } from './db/repositorio'
import type { Handle } from './ipc'
import { gravarConfigLocal, lerConfigLocal, pastaBackupPadrao } from './local'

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
      const final = `${carimbo(new Date())}-${basename(origem)}`
      copyFileSync(origem, join(pasta, final))
      return `anexos/${final}`
    }))

  handle('sistema:abrirArquivo', (caminho: unknown) =>
    tentar(async () => {
      if (typeof caminho !== 'string' || caminho === '') throw new Error('Caminho inválido')
      const base = resolve(deps.pastaBanco)
      const alvo = isAbsolute(caminho) ? resolve(caminho) : resolve(base, caminho)
      const permitido = dentro(join(base, 'anexos'), alvo) || (isAbsolute(caminho) && !rede(caminho) && /\.pdf$/i.test(alvo))
      if (!permitido) throw new Error('Só é possível abrir anexos e PDFs')
      await deps.abrirCaminho(alvo)
    }))
}

export interface DepsBanco {
  /** Pasta de dados do programa neste computador (onde fica config-local.json). */
  userData: string
  documentos: string
  /** null = o banco não abriu. */
  db: Database.Database | null
  estado: EstadoBanco
  escolherArquivoBanco(): Promise<string | null>
  escolherPasta(titulo: string): Promise<string | null>
  escolherBackup(pasta: string): Promise<string | null>
  confirmar(texto: string): Promise<boolean>
  /** Reabre o programa (os canais ficam presos ao banco aberto na partida). */
  reiniciar(): void
  abrirCaminho(caminho: string): Promise<void>
}

export function mensagemErroBanco(motivo: MotivoErroBanco, caminho: string): string {
  if (motivo === 'inacessivel') return `Não foi possível abrir o banco de dados em ${caminho}. Verifique se o computador onde ele fica está ligado e na rede.`
  if (motivo === 'versaoNova') return 'Este banco foi atualizado por uma versão mais nova do JR Orçamentos. Instale a versão nova neste computador.'
  return `O arquivo ${caminho} não é um banco do JR Orçamentos.`
}

/** DD/MM/AAAA HH:mm do backup: pelo nome do arquivo, senão pela data de modificação. */
export function dataDoBackup(arquivo: string): string {
  const m = /^jr-orcamentos (\d{4})-(\d{2})-(\d{2}) (\d{2})(\d{2})/.exec(basename(arquivo))
  if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`
  const d = statSync(arquivo).mtime
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`
}

/** Canais `sistema:` do banco deste computador: escolher/criar banco, backup e restauração. */
export function registrarBanco(deps: DepsBanco, handle: Handle): void {
  const local = (): ReturnType<typeof lerConfigLocal> => lerConfigLocal(deps.userData)
  const pastaBackup = (): string => local().pastaBackup ?? pastaBackupPadrao(deps.documentos)
  const comBanco = (): Database.Database => { if (!deps.db) throw new Error('Banco de dados indisponível'); return deps.db }

  handle('sistema:estadoBanco', () => tentar(async () => deps.estado))

  handle('sistema:tentarDeNovo', () => tentar(async () => { deps.reiniciar() }))

  handle('sistema:escolherBanco', () =>
    tentar(async () => {
      const arquivo = await deps.escolherArquivoBanco()
      if (arquivo === null) return null
      validarBancoDoPrograma(arquivo)
      gravarConfigLocal(deps.userData, { ...local(), caminhoBanco: arquivo })
      deps.reiniciar()
      return arquivo
    }))

  handle('sistema:criarBanco', () =>
    tentar(async () => {
      const db = comBanco()
      const pasta = await deps.escolherPasta('Pasta para o banco novo')
      if (pasta === null) return null
      const destino = join(pasta, 'jr-orcamentos.db')
      if (existsSync(destino)) throw new Error('Já existe um banco nesta pasta')
      await criarBancoNovo(db, destino)
      gravarConfigLocal(deps.userData, { ...local(), caminhoBanco: destino })
      deps.reiniciar()
      return destino
    }))

  handle('sistema:infoBanco', () =>
    tentar(async () => {
      const c = local()
      const pasta = c.pastaBackup ?? pastaBackupPadrao(deps.documentos)
      return { caminho: deps.estado.caminho, pastaBackup: pasta, backupAutomatico: c.backupAutomatico, ultimoBackup: ultimoBackup(pasta)?.quando.toISOString() ?? null }
    }))

  handle('sistema:definirBackup', (c: unknown) =>
    tentar(async () => {
      const o = (c ?? {}) as { pastaBackup?: unknown; backupAutomatico?: unknown }
      if (o.pastaBackup !== undefined && (typeof o.pastaBackup !== 'string' || o.pastaBackup.trim() === '')) throw new Error('Pasta de backup inválida')
      if (o.backupAutomatico !== undefined && typeof o.backupAutomatico !== 'boolean') throw new Error('Opção de backup automático inválida')
      const atual = local()
      gravarConfigLocal(deps.userData, {
        ...atual,
        pastaBackup: o.pastaBackup !== undefined ? (o.pastaBackup as string) : atual.pastaBackup,
        backupAutomatico: o.backupAutomatico !== undefined ? (o.backupAutomatico as boolean) : atual.backupAutomatico,
      })
    }))

  handle('sistema:escolherPastaBackup', () => tentar(() => deps.escolherPasta('Pasta dos backups')))

  handle('sistema:fazerBackupAgora', () => tentar(async () => fazerBackup(comBanco(), pastaBackup(), 'manual')))

  handle('sistema:abrirPastaBackup', () =>
    tentar(async () => {
      const pasta = pastaBackup()
      mkdirSync(pasta, { recursive: true })
      await deps.abrirCaminho(pasta)
    }))

  handle('sistema:restaurarBackup', () =>
    tentar(async () => {
      const db = comBanco()
      const pasta = pastaBackup()
      const arquivo = await deps.escolherBackup(pasta)
      if (arquivo === null) return false
      validarBancoDoPrograma(arquivo)
      const ok = await deps.confirmar(`Isto substitui todos os dados atuais pelos do backup de ${dataDoBackup(arquivo)}. Feche o programa nos outros computadores antes.`)
      if (!ok) return false
      await restaurar(db, deps.estado.caminho, arquivo, pasta)
      deps.reiniciar()
      return true
    }))
}

async function tentar<T>(fn: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; erro: string }> {
  try {
    return { ok: true, valor: await fn() }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) }
  }
}
