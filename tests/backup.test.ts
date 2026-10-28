import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { abrirBanco, ErroBanco } from '../src/main/db/abrir'
import { VERSAO_ATUAL, aplicarMigracao } from '../src/main/db/migracoes'
import { Repositorio } from '../src/main/db/repositorio'
import {
  backupAutomatico, backupSincrono, criarBancoNovo, fazerBackup, limparAutomaticos, nomeBackup, restaurar, temAutomaticoDoDia, ultimoBackup, validarBancoDoPrograma,
} from '../src/main/backup'
import { caminhoPadraoBanco, gravarConfigLocal, lerConfigLocal, pastaBackupPadrao } from '../src/main/local'

let dir: string
const abertos: Database.Database[] = []
const abrir = (c: string, o: Parameters<typeof abrirBanco>[1] = { criar: true }): Database.Database => {
  const d = abrirBanco(c, o); abertos.push(d); return d
}
const versao = (c: string): number => {
  const d = new Database(c, { readonly: true }); try { return d.pragma('user_version', { simple: true }) as number } finally { d.close() }
}
/** Cria um banco no esquema v3 com dados (como um banco antigo do dono). */
function bancoV3(c: string): void {
  const d = new Database(c)
  for (let v = 0; v < 3; v++) aplicarMigracao(d, v)
  d.prepare("INSERT INTO config (chave, valor) VALUES ('configOrcamento', ?)").run(JSON.stringify({
    proximaOs: 7, validadeDias: 30, formasPagamento: [], modeloPrazo: '', mensagemWhatsapp: '', diasParado: 5, mensagemRetorno: '',
  }))
  d.prepare("INSERT INTO categoria (nome) VALUES ('Antiga')").run()
  d.prepare("INSERT INTO material (nome, categoria, tipo) VALUES ('Mat v3', 'x', 'm2')").run()
  d.close()
}

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jr-backup-')) })
afterEach(() => {
  for (const d of abertos.splice(0)) { try { d.close() } catch { /* já fechado */ } }
  rmSync(dir, { recursive: true, force: true })
})

describe('abrirBanco', () => {
  test('sem criar num caminho inexistente lança inacessivel e não cria arquivo', () => {
    const c = join(dir, 'nao.db')
    expect(() => abrirBanco(c)).toThrowError(ErroBanco)
    try { abrirBanco(c) } catch (e) { expect((e as ErroBanco).motivo).toBe('inacessivel'); expect((e as ErroBanco).caminho).toBe(c) }
    expect(existsSync(c)).toBe(false)
  })

  test('com criar cria e semeia', () => {
    const c = join(dir, 'novo.db')
    const db = abrir(c)
    expect(existsSync(c)).toBe(true)
    expect(new Repositorio(db).listarMateriais().length).toBeGreaterThan(0)
    expect(db.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
  })

  test('arquivo vazio sem criar é inválido e não vira banco', () => {
    const c = join(dir, 'vazio.db')
    writeFileSync(c, '')
    expect(() => abrirBanco(c)).toThrowError(ErroBanco)
    expect(versao(c)).toBe(0)
  })

  test('arquivo qualquer (texto) lança invalido', () => {
    const c = join(dir, 'texto.db')
    writeFileSync(c, 'isto não é um banco de dados, é só um texto qualquer com mais de cem bytes '.repeat(5))
    for (const criar of [false, true]) {
      try { abrirBanco(c, { criar }); throw new Error('não lançou') } catch (e) {
        expect(e).toBeInstanceOf(ErroBanco); expect((e as ErroBanco).motivo).toBe('invalido')
      }
    }
  })

  test('caminho que é uma pasta (erro de abertura que não é de formato) é inacessivel, não invalido', () => {
    const c = join(dir, 'pasta.db')
    mkdirSync(c)
    for (const criar of [false, true]) {
      try { abrirBanco(c, { criar }); throw new Error('não lançou') } catch (e) {
        expect(e).toBeInstanceOf(ErroBanco); expect((e as ErroBanco).motivo).toBe('inacessivel')
      }
    }
  })

  test('banco travado por outra conexão (SQLITE_BUSY na leitura) é inacessivel, não invalido', () => {
    const c = join(dir, 'travado.db')
    abrir(c).close()
    const outro = new Database(c)
    try {
      outro.pragma('locking_mode = EXCLUSIVE')
      outro.exec('BEGIN EXCLUSIVE')
      for (const f of [() => abrirBanco(c), () => validarBancoDoPrograma(c)]) {
        try { f(); throw new Error('não lançou') } catch (e) {
          expect(e).toBeInstanceOf(ErroBanco); expect((e as ErroBanco).motivo).toBe('inacessivel')
        }
      }
    } finally { outro.close() }
  }, 20000)

  test('banco de outro programa (sem as tabelas) é inválido', () => {
    const c = join(dir, 'outro.db')
    const d = new Database(c); d.exec('CREATE TABLE x (a)'); d.close()
    expect(() => abrirBanco(c, { criar: true })).toThrowError(ErroBanco)
  })

  test('user_version maior que o atual lança versaoNova e não altera o arquivo', () => {
    const c = join(dir, 'futuro.db')
    abrir(c).close()
    const d = new Database(c); d.pragma(`user_version = ${VERSAO_ATUAL + 1}`); d.close()
    try { abrirBanco(c); throw new Error('não lançou') } catch (e) {
      expect(e).toBeInstanceOf(ErroBanco); expect((e as ErroBanco).motivo).toBe('versaoNova')
    }
    expect(versao(c)).toBe(VERSAO_ATUAL + 1)
    // a conexão foi fechada: dá para apagar o arquivo (Windows)
    rmSync(c)
  })

  test('banco v3 com dados: antesDeMigrar roda antes e o backup tem user_version 3', () => {
    const c = join(dir, 'v3.db')
    bancoV3(c)
    let versaoNaChamada = -1
    const db = abrir(c, {
      antesDeMigrar: (d) => {
        versaoNaChamada = d.pragma('user_version', { simple: true }) as number
        backupSincrono(d, join(dir, 'bk'), 'antes-de-atualizar')
      },
    })
    expect(versaoNaChamada).toBe(3)
    expect(db.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
    const arqs = readdirSync(join(dir, 'bk'))
    expect(arqs).toHaveLength(1)
    expect(arqs[0]).toMatch(/antes-de-atualizar\.db$/)
    expect(versao(join(dir, 'bk', arqs[0]))).toBe(3)
    expect(new Repositorio(db).listarMateriais().some((m) => m.nome === 'Mat v3')).toBe(true)
  })

  test('antesDeMigrar que lança impede a migração (continua v3)', () => {
    const c = join(dir, 'v3.db')
    bancoV3(c)
    expect(() => abrirBanco(c, { antesDeMigrar: () => { throw new Error('sem espaço') } })).toThrow('sem espaço')
    expect(versao(c)).toBe(3)
    rmSync(c)
  })

  test('banco atual não chama antesDeMigrar', () => {
    const c = join(dir, 'ok.db')
    abrir(c).close()
    let chamou = false
    abrir(c, { antesDeMigrar: () => { chamou = true } })
    expect(chamou).toBe(false)
  })
})

describe('backup', () => {
  test('nomeBackup', () => {
    const t = new Date(2026, 9, 27, 8, 2)
    expect(nomeBackup(t, 'auto')).toBe('jr-orcamentos 2026-10-27 0802.db')
    expect(nomeBackup(t, 'manual')).toBe('jr-orcamentos 2026-10-27 0802 manual.db')
    expect(nomeBackup(t, 'antes-de-restaurar')).toBe('jr-orcamentos 2026-10-27 0802 antes-de-restaurar.db')
    expect(nomeBackup(t, 'antes-de-atualizar')).toBe('jr-orcamentos 2026-10-27 0802 antes-de-atualizar.db')
  })

  test('fazerBackup gera cópia consistente com o nome do tipo', async () => {
    const db = abrir(join(dir, 'a.db'))
    const pasta = join(dir, 'novo', 'Backups')
    const t = new Date(2026, 9, 27, 8, 2)
    const arq = await fazerBackup(db, pasta, 'manual', t)
    expect(arq).toBe(join(pasta, 'jr-orcamentos 2026-10-27 0802 manual.db'))
    expect(readdirSync(pasta)).toEqual(['jr-orcamentos 2026-10-27 0802 manual.db'])
    const copia = new Database(arq, { readonly: true })
    try {
      expect(copia.pragma('integrity_check', { simple: true })).toBe('ok')
      expect((copia.prepare('SELECT COUNT(*) n FROM material').get() as { n: number }).n)
        .toBe((db.prepare('SELECT COUNT(*) n FROM material').get() as { n: number }).n)
    } finally { copia.close() }
    // no mesmo minuto, não sobrescreve
    const arq2 = await fazerBackup(db, pasta, 'manual', t)
    expect(arq2).not.toBe(arq)
    expect(readdirSync(pasta)).toHaveLength(2)
  })

  test('limparAutomaticos mantém os 30 automáticos mais novos e não apaga manual/antes-de', () => {
    const pasta = join(dir, 'bk')
    const db = abrir(join(dir, 'a.db'))
    for (let i = 0; i < 35; i++) backupSincrono(db, pasta, 'auto', new Date(2026, 8, 1 + i, 9, 0))
    backupSincrono(db, pasta, 'manual', new Date(2026, 0, 1, 9, 0))
    backupSincrono(db, pasta, 'antes-de-restaurar', new Date(2026, 0, 2, 9, 0))
    backupSincrono(db, pasta, 'antes-de-atualizar', new Date(2026, 0, 3, 9, 0))
    writeFileSync(join(pasta, 'outro.txt'), 'x')
    limparAutomaticos(pasta)
    const arqs = readdirSync(pasta)
    const autos = arqs.filter((a) => /^jr-orcamentos \d{4}-\d{2}-\d{2} \d{4}\.db$/.test(a))
    expect(autos).toHaveLength(30)
    expect(autos).not.toContain('jr-orcamentos 2026-09-01 0900.db')
    expect(autos).toContain('jr-orcamentos 2026-10-05 0900.db')
    expect(arqs).toHaveLength(30 + 3 + 1)
  })

  test('temAutomaticoDoDia e ultimoBackup', () => {
    const pasta = join(dir, 'bk')
    expect(ultimoBackup(pasta)).toBeNull()
    expect(temAutomaticoDoDia(pasta, '2026-10-27')).toBe(false)
    const db = abrir(join(dir, 'a.db'))
    backupSincrono(db, pasta, 'manual', new Date(2026, 9, 27, 8, 2))
    expect(temAutomaticoDoDia(pasta, '2026-10-27')).toBe(false)
    const a = backupSincrono(db, pasta, 'auto', new Date(2026, 9, 26, 8, 2))
    expect(temAutomaticoDoDia(pasta, '2026-10-27')).toBe(false)
    expect(temAutomaticoDoDia(pasta, '2026-10-26')).toBe(true)
    const b = backupSincrono(db, pasta, 'auto', new Date(2026, 9, 27, 9, 30))
    expect(temAutomaticoDoDia(pasta, '2026-10-27')).toBe(true)
    utimesSync(join(pasta, nomeBackup(new Date(2026, 9, 27, 8, 2), 'manual')), new Date(2026, 8, 1), new Date(2026, 8, 1))
    utimesSync(a, new Date(2026, 9, 1), new Date(2026, 9, 1))
    utimesSync(b, new Date(2026, 9, 2), new Date(2026, 9, 2))
    const u = ultimoBackup(pasta)!
    expect(u.arquivo).toBe(b)
    expect(u.quando.getTime()).toBe(new Date(2026, 9, 2).getTime())
  })
})

describe('busy_timeout', () => {
  /** Ordem dos pragmas executados durante `fn`: o timeout precisa vir antes de qualquer leitura (trava momentânea de outro PC). */
  const pragmasDe = (fn: () => void): string[] => {
    const espiao = vi.spyOn(Database.prototype, 'pragma')
    try { fn(); return espiao.mock.calls.map((c) => String(c[0])) } finally { espiao.mockRestore() }
  }

  test('abrirBanco define busy_timeout antes de ler user_version / journal_mode', () => {
    const c = join(dir, 'a.db')
    abrir(c).close()
    const ordem = pragmasDe(() => { abrir(c, undefined).close() })
    expect(ordem[0]).toMatch(/^busy_timeout/)
  })

  test('validarBancoDoPrograma define busy_timeout antes de ler', () => {
    const c = join(dir, 'a.db')
    abrir(c).close()
    expect(pragmasDe(() => validarBancoDoPrograma(c))[0]).toMatch(/^busy_timeout/)
  })
})

describe('restaurar', () => {
  test('cria antes-de-restaurar, traz os dados do backup, migra backup v3 e mantém proximaOs = maior', async () => {
    const principal = join(dir, 'principal.db')
    const pasta = join(dir, 'bk')
    const bk = join(dir, 'velho.db')
    bancoV3(bk) // proximaOs 7, tem "Mat v3"
    const db = abrir(principal)
    const repo = new Repositorio(db)
    const cfg = repo.lerConfigOrcamento()
    repo.salvarConfigOrcamento({ ...cfg, proximaOs: 1500 })
    expect(repo.listarMateriais().some((m) => m.nome === 'Mat v3')).toBe(false)

    await restaurar(db, principal, bk, pasta)

    const arqs = readdirSync(pasta)
    expect(arqs).toHaveLength(1)
    expect(arqs[0]).toMatch(/antes-de-restaurar\.db$/)
    const guardado = new Database(join(pasta, arqs[0]), { readonly: true })
    try { expect((guardado.prepare("SELECT COUNT(*) n FROM material WHERE nome='Mat v3'").get() as { n: number }).n).toBe(0) } finally { guardado.close() }

    const depois = new Repositorio(db)
    expect(depois.listarMateriais().some((m) => m.nome === 'Mat v3')).toBe(true)
    expect(db.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
    expect(depois.lerConfigOrcamento().proximaOs).toBe(1500)
    // o arquivo em disco também está restaurado
    const lido = new Database(principal, { readonly: true })
    try { expect((lido.prepare("SELECT COUNT(*) n FROM material WHERE nome='Mat v3'").get() as { n: number }).n).toBe(1) } finally { lido.close() }
  })

  test('backup sem configOrcamento: restaura mesmo assim e a numeração de OS não volta', async () => {
    const principal = join(dir, 'principal.db')
    const bk = join(dir, 'sem-config.db')
    const b = abrir(bk)
    b.prepare("DELETE FROM config WHERE chave = 'configOrcamento'").run()
    b.close()
    const db = abrir(principal)
    const repo = new Repositorio(db)
    repo.salvarConfigOrcamento({ ...repo.lerConfigOrcamento(), proximaOs: 1500 })

    await restaurar(db, principal, bk, join(dir, 'pasta'))

    expect(new Repositorio(db).lerConfigOrcamento().proximaOs).toBe(1500)
  })

  test('banco configurado ausente: lança inacessivel e não cria arquivo nenhum no caminho', async () => {
    const principal = join(dir, 'principal.db')
    const db = abrir(principal)
    const bk = join(dir, 'bom.db')
    abrir(bk).close()
    const sumido = join(dir, 'sumiu', 'x.db')
    await expect(restaurar(db, sumido, bk, join(dir, 'bk'))).rejects.toMatchObject({ motivo: 'inacessivel' })
    expect(existsSync(sumido)).toBe(false)
    expect(existsSync(join(dir, 'bk'))).toBe(false)
  })

  test('backup inválido: nada é substituído e nenhum backup é criado', async () => {
    const principal = join(dir, 'principal.db')
    const db = abrir(principal)
    const lixo = join(dir, 'lixo.db')
    writeFileSync(lixo, 'nada de banco aqui '.repeat(20))
    await expect(restaurar(db, principal, lixo, join(dir, 'bk'))).rejects.toBeInstanceOf(ErroBanco)
    expect(existsSync(join(dir, 'bk'))).toBe(false)
    expect(new Repositorio(db).listarMateriais().length).toBeGreaterThan(0)
  })
})

describe('criarBancoNovo', () => {
  test('leva cadastros, empresa, logo e config; zero orçamentos e clientes; próxima OS = 1; banco atual intacto', async () => {
    const principal = join(dir, 'principal.db')
    const db = abrir(principal)
    const repo = new Repositorio(db)
    const cliente = db.prepare("INSERT INTO cliente (nome, atualizado_em) VALUES ('Fulano', '2026-01-01')").run().lastInsertRowid
    db.prepare(`INSERT INTO orcamento (os, data, cliente_id, cliente_json, atendente, status, dados_json, total, versao, criado_em, atualizado_em)
      VALUES (1, '2026-01-01', ?, '{}', 'x', 'rascunho', '{}', 100, 1, 'a', 'b')`).run(cliente)
    repo.salvarConfigOrcamento({ ...repo.lerConfigOrcamento(), proximaOs: 1500 })
    db.prepare("INSERT INTO config (chave, valor) VALUES ('logo', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run(JSON.stringify('data:image/png;base64,AAA'))
    const nMat = repo.listarMateriais().length
    const empresa = (db.prepare("SELECT valor FROM config WHERE chave='empresa'").get() as { valor: string }).valor

    const destino = join(dir, 'pasta', 'novo.db')
    await criarBancoNovo(db, destino)

    const n = new Database(destino, { readonly: true })
    try {
      expect((n.prepare('SELECT COUNT(*) n FROM material').get() as { n: number }).n).toBe(nMat)
      expect((n.prepare('SELECT COUNT(*) n FROM material_preco').get() as { n: number }).n)
        .toBe((db.prepare('SELECT COUNT(*) n FROM material_preco').get() as { n: number }).n)
      expect((n.prepare('SELECT COUNT(*) n FROM material_historico').get() as { n: number }).n)
        .toBe((db.prepare('SELECT COUNT(*) n FROM material_historico').get() as { n: number }).n)
      expect((n.prepare('SELECT COUNT(*) n FROM orcamento').get() as { n: number }).n).toBe(0)
      expect((n.prepare('SELECT COUNT(*) n FROM cliente').get() as { n: number }).n).toBe(0)
      expect((n.prepare("SELECT valor FROM config WHERE chave='empresa'").get() as { valor: string }).valor).toBe(empresa)
      expect(JSON.parse((n.prepare("SELECT valor FROM config WHERE chave='logo'").get() as { valor: string }).valor)).toBe('data:image/png;base64,AAA')
      expect(JSON.parse((n.prepare("SELECT valor FROM config WHERE chave='configOrcamento'").get() as { valor: string }).valor).proximaOs).toBe(1)
      expect(n.pragma('user_version', { simple: true })).toBe(VERSAO_ATUAL)
    } finally { n.close() }
    expect(readdirSync(join(dir, 'pasta'))).toEqual(['novo.db'])

    // banco atual intacto
    expect((db.prepare('SELECT COUNT(*) n FROM orcamento').get() as { n: number }).n).toBe(1)
    expect((db.prepare('SELECT COUNT(*) n FROM cliente').get() as { n: number }).n).toBe(1)
    expect(new Repositorio(db).lerConfigOrcamento().proximaOs).toBe(1500)
    // o novo abre normalmente
    expect(new Repositorio(abrir(destino, undefined)).lerConfigOrcamento().proximaOs).toBe(1)
  })

  test('num destino que já existe lança e não sobrescreve', async () => {
    const db = abrir(join(dir, 'principal.db'))
    const destino = join(dir, 'existente.db')
    writeFileSync(destino, 'conteudo do dono')
    await expect(criarBancoNovo(db, destino)).rejects.toThrow('Já existe um banco nesta pasta')
    expect(readdirSync(dir).filter((f) => f.startsWith('existente'))).toEqual(['existente.db'])
  })
})

describe('config local', () => {
  test('ausente → padrão; grava e lê de volta; inválido → padrão', () => {
    expect(lerConfigLocal(dir)).toEqual({ caminhoBanco: null, pastaBackup: null, backupAutomatico: false })
    const c = { caminhoBanco: 'Z:\\JR\\jr-orcamentos.db', pastaBackup: 'C:\\Backups JR', backupAutomatico: true }
    gravarConfigLocal(dir, c)
    expect(lerConfigLocal(dir)).toEqual(c)
    expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([])
    writeFileSync(join(dir, 'config-local.json'), '{ quebrado')
    expect(lerConfigLocal(dir)).toEqual({ caminhoBanco: null, pastaBackup: null, backupAutomatico: false })
  })

  test('caminhos padrão', () => {
    expect(caminhoPadraoBanco('C:\\u')).toBe(join('C:\\u', 'jr-orcamentos.db'))
    expect(pastaBackupPadrao('C:\\Docs')).toBe(join('C:\\Docs', 'Backups JR'))
  })
})

describe('backup automático', () => {
  test('faz um backup no dia e não repete na hora seguinte', async () => {
    const db = abrir(join(dir, 'p.db')); const pasta = join(dir, 'bk')
    const avisos: string[] = []
    await backupAutomatico(db, pasta, (t) => avisos.push(t), new Date(2026, 9, 27, 10, 0))
    await backupAutomatico(db, pasta, (t) => avisos.push(t), new Date(2026, 9, 27, 11, 0))
    expect(readdirSync(pasta)).toEqual(['jr-orcamentos 2026-10-27 1000.db'])
    expect(avisos).toEqual([])
  })

  test('falha vira aviso com o motivo e não lança', async () => {
    const db = abrir(join(dir, 'p.db'))
    const arquivo = join(dir, 'arquivo'); writeFileSync(arquivo, 'x') // "pasta" é um arquivo: não dá para gravar
    const avisos: string[] = []
    await expect(backupAutomatico(db, join(arquivo, 'sub'), (t) => avisos.push(t), new Date())).resolves.toBeUndefined()
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatch(/^Backup automático não feito: /)
  })
})
