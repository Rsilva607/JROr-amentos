import Database from 'better-sqlite3'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { ErroBanco, conferirBanco, motivoDoErroSqlite } from './db/abrir'
import { migrar } from './db/migracoes'
import { Repositorio } from './db/repositorio'

export type TipoBackup = 'auto' | 'manual' | 'antes-de-restaurar' | 'antes-de-atualizar'

const p2 = (n: number): string => String(n).padStart(2, '0')
const diaLocal = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`

export function nomeBackup(agora: Date, tipo: TipoBackup): string {
  const base = `jr-orcamentos ${diaLocal(agora)} ${p2(agora.getHours())}${p2(agora.getMinutes())}`
  return tipo === 'auto' ? `${base}.db` : `${base} ${tipo}.db`
}

/** Nome livre na pasta: no mesmo minuto acrescenta " (2)", " (3)"... antes de ".db". Nunca sobrescreve. */
function destinoLivre(pasta: string, nome: string): string {
  let alvo = join(pasta, nome)
  for (let i = 2; existsSync(alvo); i++) alvo = join(pasta, nome.replace(/\.db$/, ` (${i}).db`))
  return alvo
}

/** Grava em arquivo temporário e só então dá o nome final, para nunca listar um backup pela metade. */
export async function fazerBackup(db: Database.Database, pasta: string, tipo: TipoBackup, agora: Date = new Date()): Promise<string> {
  mkdirSync(pasta, { recursive: true })
  const final = destinoLivre(pasta, nomeBackup(agora, tipo))
  const tmp = final + '.tmp'
  rmSync(tmp, { force: true })
  try {
    await db.backup(tmp)
    renameSync(tmp, final)
  } catch (e) {
    rmSync(tmp, { force: true })
    throw e
  }
  return final
}

/** Versão síncrona (VACUUM INTO), para rodar dentro de `antesDeMigrar`. */
export function backupSincrono(db: Database.Database, pasta: string, tipo: TipoBackup, agora: Date = new Date()): string {
  mkdirSync(pasta, { recursive: true })
  const final = destinoLivre(pasta, nomeBackup(agora, tipo))
  const tmp = final + '.tmp'
  rmSync(tmp, { force: true })
  try {
    db.prepare('VACUUM INTO ?').run(tmp)
    renameSync(tmp, final)
  } catch (e) {
    rmSync(tmp, { force: true })
    throw e
  }
  return final
}

const RE_AUTO = /^jr-orcamentos (\d{4}-\d{2}-\d{2}) (\d{4})(?: \(\d+\))?\.db$/
const RE_QUALQUER = /^jr-orcamentos \d{4}-\d{2}-\d{2} \d{4}(?: (?:manual|antes-de-restaurar|antes-de-atualizar))?(?: \(\d+\))?\.db$/

function listar(pasta: string): string[] {
  try { return readdirSync(pasta) } catch { return [] }
}

/** Só os automáticos: mantém os `manter` mais novos. */
export function limparAutomaticos(pasta: string, manter = 30): void {
  const autos = listar(pasta).filter((n) => RE_AUTO.test(n))
    .sort((a, b) => {
      const ka = a.replace(RE_AUTO, '$1 $2'); const kb = b.replace(RE_AUTO, '$1 $2')
      return ka === kb ? a.localeCompare(b) : ka.localeCompare(kb)
    })
  for (const n of autos.slice(0, Math.max(0, autos.length - manter))) {
    try { unlinkSync(join(pasta, n)) } catch { /* em uso: tenta na próxima vez */ }
  }
}

export function temAutomaticoDoDia(pasta: string, hoje: string): boolean {
  return listar(pasta).some((n) => RE_AUTO.exec(n)?.[1] === hoje)
}

export function ultimoBackup(pasta: string): { arquivo: string; quando: Date } | null {
  let melhor: { arquivo: string; quando: Date } | null = null
  for (const n of listar(pasta)) {
    if (!RE_QUALQUER.test(n)) continue
    const arquivo = join(pasta, n)
    try {
      const quando = statSync(arquivo).mtime
      if (!melhor || quando > melhor.quando) melhor = { arquivo, quando }
    } catch { /* sumiu */ }
  }
  return melhor
}

/** Abre somente leitura e confere que é um banco do programa (não vazio, versão conhecida). */
export function validarBancoDoPrograma(caminho: string): void {
  let db: Database.Database
  try {
    db = new Database(caminho, { readonly: true, fileMustExist: true })
  } catch (e) {
    throw new ErroBanco(motivoDoErroSqlite(e), caminho, e instanceof Error ? e.message : undefined)
  }
  try {
    db.pragma('busy_timeout = 5000')
    conferirBanco(db, caminho, false)
  } finally { db.close() }
}

/**
 * Cria um banco novo a partir do atual: mantém cadastros, empresa, logo e configurações; apaga orçamentos e
 * clientes; próxima OS = 1. O atual não é alterado. Nunca sobrescreve o destino.
 */
export async function criarBancoNovo(dbAtual: Database.Database, destino: string): Promise<void> {
  if (existsSync(destino)) throw new Error('Já existe um banco nesta pasta')
  mkdirSync(dirname(destino), { recursive: true })
  const tmp = destino + '.novo.tmp'
  rmSync(tmp, { force: true })
  try {
    await dbAtual.backup(tmp)
    const novo = new Database(tmp)
    try {
      novo.pragma('foreign_keys = ON')
      novo.transaction(() => {
        novo.prepare('DELETE FROM orcamento').run() // antes de cliente (orcamento.cliente_id)
        novo.prepare('DELETE FROM cliente').run()
        const r = novo.prepare("SELECT valor FROM config WHERE chave = 'configOrcamento'").get() as { valor: string } | undefined
        if (r) {
          // gravação direta: salvarConfigOrcamento nunca baixa a numeração
          novo.prepare("UPDATE config SET valor = ? WHERE chave = 'configOrcamento'")
            .run(JSON.stringify({ ...JSON.parse(r.valor), proximaOs: 1 }))
        }
      }).immediate()
      novo.exec('VACUUM')
    } finally { novo.close() }
    if (existsSync(destino)) throw new Error('Já existe um banco nesta pasta')
    renameSync(tmp, destino)
  } catch (e) {
    rmSync(tmp, { force: true })
    throw e
  }
}

/**
 * Substitui os dados do banco por um backup. Ordem: valida o backup; grava o backup "antes-de-restaurar";
 * só então copia. A numeração de OS fica com o maior valor entre o backup e o banco atual.
 */
export async function restaurar(dbAtual: Database.Database, caminhoBanco: string, arquivoBackup: string, pastaBackup: string): Promise<void> {
  if (!existsSync(caminhoBanco)) throw new ErroBanco('inacessivel', caminhoBanco)
  validarBancoDoPrograma(arquivoBackup)
  await fazerBackup(dbAtual, pastaBackup, 'antes-de-restaurar')
  const configAtual = new Repositorio(dbAtual).lerConfigOrcamento()
  const osAtual = configAtual.proximaOs
  const origem = new Database(arquivoBackup, { readonly: true, fileMustExist: true })
  try {
    await origem.backup(caminhoBanco) // a própria API de backup muda o "cookie" do esquema do destino: conexões abertas recarregam
  } finally { origem.close() }
  // Migra e acerta a numeração numa conexão nova (a atual segue aberta e vê o novo conteúdo).
  const novo = new Database(caminhoBanco, { fileMustExist: true })
  try {
    novo.pragma('busy_timeout = 5000')
    novo.pragma('foreign_keys = ON')
    migrar(novo)
    const repo = new Repositorio(novo)
    // backup sem a chave (ex.: banco criado por versão antiga): parte da configuração deste banco, para não perder dados nem repetir OS
    repo.garantirConfigOrcamento(configAtual)
    repo.salvarConfigOrcamento({ ...repo.lerConfigOrcamento(), proximaOs: osAtual }) // só aumenta: vira max(backup, atual)
  } finally { novo.close() }
}

/** Backup automático do dia: nada se já houver um de hoje. Nunca lança: a falha vira aviso e tenta na próxima hora. */
export async function backupAutomatico(db: Database.Database, pasta: string, avisar: (texto: string) => void, agora: Date = new Date()): Promise<void> {
  try {
    if (temAutomaticoDoDia(pasta, diaLocal(agora))) return
    await fazerBackup(db, pasta, 'auto', agora)
    limparAutomaticos(pasta)
  } catch (e) {
    avisar(`Backup automático não feito: ${e instanceof Error ? e.message : String(e)}`)
  }
}
