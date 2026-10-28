import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** Configuração própria deste computador (fica em userData, nunca no banco compartilhado). */
export interface ConfigLocal { caminhoBanco: string | null; pastaBackup: string | null; backupAutomatico: boolean }

const ARQUIVO = 'config-local.json'
const PADRAO: ConfigLocal = { caminhoBanco: null, pastaBackup: null, backupAutomatico: false }

export function lerConfigLocal(pastaUserData: string): ConfigLocal {
  try {
    const bruto = JSON.parse(readFileSync(join(pastaUserData, ARQUIVO), 'utf8')) as Partial<ConfigLocal> | null
    if (!bruto || typeof bruto !== 'object') return { ...PADRAO }
    const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
    return { caminhoBanco: texto(bruto.caminhoBanco), pastaBackup: texto(bruto.pastaBackup), backupAutomatico: bruto.backupAutomatico === true }
  } catch {
    return { ...PADRAO }
  }
}

export function gravarConfigLocal(pastaUserData: string, c: ConfigLocal): void {
  const destino = join(pastaUserData, ARQUIVO)
  const tmp = destino + '.tmp'
  if (!existsSync(dirname(destino))) mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(tmp, JSON.stringify(c, null, 2), 'utf8')
  renameSync(tmp, destino)
}

export function caminhoPadraoBanco(pastaUserData: string): string { return join(pastaUserData, 'jr-orcamentos.db') }
export function pastaBackupPadrao(documentos: string): string { return join(documentos, 'Backups JR') }
