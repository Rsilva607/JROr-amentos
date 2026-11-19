import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** Configuração própria deste computador (fica em userData, nunca no banco compartilhado). */
export interface ConfigLocal { caminhoBanco: string | null; pastaBackup: string | null; backupAutomatico: boolean
  /** A configuração foi refeita porque o arquivo estava danificado: pedir para conferir o backup. Some ao salvar o backup. */
  revisarBackup?: boolean
  /** Acesso pelo celular (Wi-Fi da loja): PIN guardado como `sal:hash` e os celulares já liberados (hash do token). */
  celular?: ConfigCelular
}

/** `segredo`: entregue ao app no 1º PIN; depois o app só fala com o PC que provar que o conhece (um PC falso na rede não consegue). */
export interface ConfigCelular { ligado: boolean; pin: string | null; sessoes: string[]; segredo?: string }

function lerCelular(v: unknown): ConfigCelular | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const o = v as Record<string, unknown>
  return {
    ligado: o.ligado === true,
    pin: typeof o.pin === 'string' && /^[0-9a-f]+:[0-9a-f]+$/.test(o.pin) ? o.pin : null,
    sessoes: Array.isArray(o.sessoes) ? o.sessoes.filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)).slice(-20) : [],
    ...(typeof o.segredo === 'string' && /^[0-9a-f]{64}$/.test(o.segredo) ? { segredo: o.segredo } : {}),
  }
}

const ARQUIVO = 'config-local.json'
const PADRAO: ConfigLocal = { caminhoBanco: null, pastaBackup: null, backupAutomatico: false }

/**
 * Arquivo ausente = padrão (primeira execução). Arquivo que existe mas não dá para ler/entender = `danificada`:
 * quem chama não pode cair no banco padrão, que seria um banco separado dos outros computadores.
 */
export function lerConfigLocalChecada(pastaUserData: string): { config: ConfigLocal; danificada: boolean } {
  let texto: string
  try {
    texto = readFileSync(join(pastaUserData, ARQUIVO), 'utf8')
  } catch (e) {
    return { config: { ...PADRAO }, danificada: (e as { code?: unknown } | null)?.code !== 'ENOENT' }
  }
  try {
    const bruto = JSON.parse(texto) as Partial<ConfigLocal> | null
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return { config: { ...PADRAO }, danificada: true }
    const t = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
    return { config: { caminhoBanco: t(bruto.caminhoBanco), pastaBackup: t(bruto.pastaBackup), backupAutomatico: bruto.backupAutomatico === true, ...(bruto.revisarBackup === true ? { revisarBackup: true } : {}), ...(lerCelular(bruto.celular) ? { celular: lerCelular(bruto.celular) } : {}) }, danificada: false }
  } catch {
    return { config: { ...PADRAO }, danificada: true }
  }
}

export function lerConfigLocal(pastaUserData: string): ConfigLocal { return lerConfigLocalChecada(pastaUserData).config }

export function gravarConfigLocal(pastaUserData: string, c: ConfigLocal): void {
  const destino = join(pastaUserData, ARQUIVO)
  const tmp = destino + '.tmp'
  if (!existsSync(dirname(destino))) mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(tmp, JSON.stringify(c, null, 2), 'utf8')
  renameSync(tmp, destino)
}

export function caminhoPadraoBanco(pastaUserData: string): string { return join(pastaUserData, 'jr-orcamentos.db') }
export function pastaBackupPadrao(documentos: string): string { return join(documentos, 'Backups JR') }
