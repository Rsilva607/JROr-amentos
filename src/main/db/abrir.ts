import Database from 'better-sqlite3'
import { existsSync } from 'node:fs'
import seedPadrao from '../../../seed/cadastro-inicial.json'
import type { SeedJson } from '@shared/seed'
import { VERSAO_ATUAL, migrar } from './migracoes'
import { Repositorio } from './repositorio'

export type MotivoErroBanco = 'inacessivel' | 'invalido' | 'versaoNova'

export class ErroBanco extends Error {
  constructor(public motivo: MotivoErroBanco, public caminho: string, detalhe?: string) {
    super(
      motivo === 'inacessivel' ? `Não foi possível acessar o banco de dados em ${caminho}.`
        : motivo === 'versaoNova' ? `O banco em ${caminho} foi criado por uma versão mais nova do programa.`
          : `O arquivo ${caminho} não é um banco de dados do programa.` + (detalhe ? ` (${detalhe})` : ''))
    this.name = 'ErroBanco'
  }
}

export interface OpcoesAbrir {
  /** Só a primeira vez: permite criar o arquivo se não existir. Sem isso, arquivo ausente é erro. */
  criar?: boolean
  /** Chamado com o banco ainda na versão antiga, antes de qualquer migração. Se lançar, nada é migrado. */
  antesDeMigrar?: (db: Database.Database) => void
  seed?: SeedJson
}

/** Só estes códigos dizem "o arquivo não é um banco": o resto (BUSY, CANTOPEN, erro de E/S na rede) é falta de acesso. */
export function motivoDoErroSqlite(e: unknown): 'invalido' | 'inacessivel' {
  const codigo = (e as { code?: unknown } | null)?.code
  return codigo === 'SQLITE_NOTADB' || codigo === 'SQLITE_CORRUPT' ? 'invalido' : 'inacessivel'
}

/** Verifica se o banco aberto é do programa; devolve o user_version. Lança ErroBanco('invalido'|'versaoNova'). */
export function conferirBanco(db: Database.Database, caminho: string, permitirVazio: boolean): number {
  let versao: number
  let tabelas: string[]
  try {
    versao = db.pragma('user_version', { simple: true }) as number
    tabelas = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name)
  } catch (e) {
    throw new ErroBanco(motivoDoErroSqlite(e), caminho, e instanceof Error ? e.message : undefined)
  }
  if (versao > VERSAO_ATUAL) throw new ErroBanco('versaoNova', caminho)
  if (versao === 0) {
    if (tabelas.length === 0 && permitirVazio) return 0
    throw new ErroBanco('invalido', caminho)
  }
  if (!tabelas.includes('material') || !tabelas.includes('config')) throw new ErroBanco('invalido', caminho)
  return versao
}

/**
 * Abre o banco. Nunca cria o arquivo sem `criar`; recusa arquivos que não são do programa e bancos de
 * versão mais nova; chama `antesDeMigrar` (que deve gravar um backup) antes de qualquer migração.
 * Aceita ':memory:'.
 */
export function abrirBanco(caminho: string, opcoes: OpcoesAbrir = {}): Database.Database {
  const seed = opcoes.seed ?? (seedPadrao as unknown as SeedJson)
  const memoria = caminho === ':memory:'
  if (!memoria && !opcoes.criar && !existsSync(caminho)) throw new ErroBanco('inacessivel', caminho)
  let db: Database.Database
  try {
    db = new Database(caminho, memoria || opcoes.criar ? {} : { fileMustExist: true })
  } catch (e) {
    throw new ErroBanco(motivoDoErroSqlite(e), caminho, e instanceof Error ? e.message : undefined)
  }
  try {
    db.pragma('busy_timeout = 5000') // antes de qualquer leitura: uma trava momentânea de outro PC não vira "inacessível"
    const versao = conferirBanco(db, caminho, memoria || opcoes.criar === true)
    db.pragma('journal_mode = DELETE')
    db.pragma('foreign_keys = ON')
    if (versao > 0 && versao < VERSAO_ATUAL) opcoes.antesDeMigrar?.(db)
    migrar(db)
    const vazio = (db.prepare('SELECT COUNT(*) AS n FROM material').get() as { n: number }).n === 0
    if (vazio) new Repositorio(db).semear(seed)
    new Repositorio(db).garantirConfigOrcamento(seed.configOrcamento)
    return db
  } catch (e) {
    try { db.close() } catch { /* já fechado */ }
    throw e
  }
}
