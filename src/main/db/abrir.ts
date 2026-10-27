import Database from 'better-sqlite3'
import seedPadrao from '../../../seed/cadastro-inicial.json'
import type { SeedJson } from '@shared/seed'
import { migrar } from './migracoes'
import { Repositorio } from './repositorio'

/**
 * Abre (ou cria) o banco, aplica as migrações e, se não houver nenhum material,
 * insere o cadastro inicial. Aceita ':memory:'.
 */
export function abrirBanco(caminho: string, seed: SeedJson = seedPadrao as unknown as SeedJson): Database.Database {
  const db = new Database(caminho)
  db.pragma('journal_mode = DELETE')
  db.pragma('busy_timeout = 5000')
  db.pragma('foreign_keys = ON')
  migrar(db)
  const vazio = (db.prepare('SELECT COUNT(*) AS n FROM material').get() as { n: number }).n === 0
  if (vazio) new Repositorio(db).semear(seed)
  new Repositorio(db).garantirConfigOrcamento(seed.configOrcamento)
  return db
}
