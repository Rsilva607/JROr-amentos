import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type Database from 'better-sqlite3'
import { abrirBanco } from '../src/main/db/abrir'
import { Repositorio } from '../src/main/db/repositorio'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import type { Cadastro } from '@shared/motor/tipos'
import { GABARITOS } from './fixtures/gabaritos'

const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}

let db: Database.Database
let cad: Cadastro
beforeAll(() => { db = abrirBanco(':memory:'); cad = new Repositorio(db).carregarCadastro() })
afterAll(() => db.close())

describe('gabaritos pelo caminho seed → banco → carregarCadastro → motor', () => {
  for (const t of GABARITOS) {
    test(t.nome, () => {
      const p = [...cad.produtos.values()].find((x) => x.nome === t.produto)
      if (!p) throw new Error(`Produto não encontrado no banco: ${t.produto}`)
      expect(calcularItem({ ...vazio, produtoId: p.id, ...t.entrada }, cad).total).toBe(t.total)
    })
  }
})
