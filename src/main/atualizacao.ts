import { createHash, verify } from 'crypto'
import { createReadStream } from 'fs'
import { readdir, unlink, writeFile } from 'fs/promises'
import { join } from 'path'

/**
 * Chave pública da JR. A privada fica em ~/.jr-atualizacao no PC de desenvolvimento e assina cada instalador
 * (assinar-instalador.mjs). Sem ela, os PCs param de aceitar atualizações pela rede.
 */
const CHAVE_PUBLICA = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAd27K/Z4wzWWg+VLP5tseO9dBJKhZeGind9xcoezTmRQ=
-----END PUBLIC KEY-----`

/** SHA-256 do arquivo, lido aos pedaços (o instalador tem ~130 MB). */
async function resumo(arquivo: string): Promise<Buffer> {
  const h = createHash('sha256')
  for await (const pedaco of createReadStream(arquivo)) h.update(pedaco as Buffer)
  return h.digest()
}

/**
 * A assinatura (base64, do arquivo .sig) é da chave da JR sobre o SHA-256 deste instalador + o nome dele?
 * O nome entra na assinatura para um instalador antigo não ser renomeado como versão nova (voltar de versão).
 */
export async function assinaturaConfere(arquivo: string, nome: string, assinatura: string, chave = CHAVE_PUBLICA): Promise<boolean> {
  try {
    const assinado = Buffer.concat([await resumo(arquivo), Buffer.from(nome.normalize('NFC'))])
    return verify(null, assinado, chave, Buffer.from(assinatura.trim(), 'base64'))
  } catch { return false }
}

/** Nome que o electron-builder dá ao instalador: "JR Orçamentos Setup 1.0.13.exe". */
const INSTALADOR = /^JR Orçamentos Setup (\d+)\.(\d+)\.(\d+)\.exe$/i

const maior = (a: number[], b: number[]): boolean => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

/**
 * O instalador mais novo da pasta de atualização, se for mais novo que a versão `atual` ("1.0.12").
 * Pasta ausente ou fora do ar = sem atualização.
 */
export async function acharAtualizacao(pasta: string, atual: string): Promise<{ arquivo: string; versao: string } | null> {
  let nomes: string[]
  try { nomes = await readdir(pasta) } catch { return null }
  let melhor = atual.split('.').map(Number)
  let achado: string | null = null
  for (const n of nomes) {
    const m = INSTALADOR.exec(n.normalize('NFC'))
    if (!m) continue
    const v = m.slice(1).map(Number)
    if (maior(v, melhor)) { melhor = v; achado = n }
  }
  return achado ? { arquivo: join(pasta, achado), versao: melhor.join('.') } : null
}

/** Este usuário pode gravar na pasta? (Program Files não: aí o instalador precisa de permissão de administrador.) */
export async function podeGravar(pasta: string): Promise<boolean> {
  const teste = join(pasta, `.jr-teste-${process.pid}`)
  try { await writeFile(teste, ''); await unlink(teste); return true } catch { return false }
}
