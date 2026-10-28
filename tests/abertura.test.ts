import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { verificarAcesso } from '../src/main/alcance'
import { abrirParaUso, MENSAGEM_CONFIG_DANIFICADA } from '../src/main/abertura'
import { abrirBanco } from '../src/main/db/abrir'
import { gravarConfigLocal, lerConfigLocalChecada } from '../src/main/local'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jr-abr-')) })
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

describe('verificarAcesso', () => {
  test('ok / ausente conforme o fs', async () => {
    expect(await verificarAcesso(dir, 5000)).toBe('ok')
    expect(await verificarAcesso(join(dir, 'nao-existe'), 5000)).toBe('ausente')
  })

  test('fs que nunca responde: "tempo" depois do limite', async () => {
    vi.useFakeTimers()
    try {
      const p = verificarAcesso('\\\\PC-DESLIGADO\\JR', 8000, { access: () => new Promise<void>(() => { /* nunca resolve */ }) })
      await vi.advanceTimersByTimeAsync(8000)
      expect(await p).toBe('tempo')
    } finally { vi.useRealTimers() }
  })

  test('erro que não é "não existe" (rede caída) é "tempo"/inacessível, nunca "ok"', async () => {
    const r = await verificarAcesso('x', 1000, { access: async () => { throw Object.assign(new Error('rede'), { code: 'EHOSTUNREACH' }) } })
    expect(r).toBe('tempo')
  })
})

describe('config local danificada', () => {
  test('ausente = padrão, não danificada; ilegível/inválida = danificada', () => {
    expect(lerConfigLocalChecada(dir)).toEqual({ config: { caminhoBanco: null, pastaBackup: null, backupAutomatico: false }, danificada: false })
    writeFileSync(join(dir, 'config-local.json'), '{ isto não é json')
    expect(lerConfigLocalChecada(dir).danificada).toBe(true)
    writeFileSync(join(dir, 'config-local.json'), 'null')
    expect(lerConfigLocalChecada(dir).danificada).toBe(true)
    gravarConfigLocal(dir, { caminhoBanco: 'X:\\a.db', pastaBackup: null, backupAutomatico: false })
    expect(lerConfigLocalChecada(dir)).toMatchObject({ danificada: false, config: { caminhoBanco: 'X:\\a.db' } })
  })
})

describe('abrirParaUso', () => {
  test('config danificada: tela de banco indisponível, não abre nem cria banco nenhum', async () => {
    writeFileSync(join(dir, 'config-local.json'), '{ quebrado')
    const abrir = vi.fn(abrirBanco)
    const r = await abrirParaUso(dir, { abrir })
    expect(r.db).toBeNull()
    expect(r.estado).toMatchObject({ aberto: false, motivo: 'configuracao', mensagem: MENSAGEM_CONFIG_DANIFICADA })
    expect(MENSAGEM_CONFIG_DANIFICADA).toBe('A configuração deste computador (config-local.json) está danificada. Escolha o arquivo do banco de novo.')
    expect(abrir).not.toHaveBeenCalled()
    expect(existsSync(join(dir, 'jr-orcamentos.db'))).toBe(false)
  })

  test('banco configurado que não responde: inacessível sem tentar abrir', async () => {
    gravarConfigLocal(dir, { caminhoBanco: '\\\\PC-DESLIGADO\\JR\\jr-orcamentos.db', pastaBackup: null, backupAutomatico: false })
    const abrir = vi.fn(abrirBanco)
    const r = await abrirParaUso(dir, { abrir, acessar: async () => 'tempo' })
    expect(r.db).toBeNull()
    expect(r.estado).toMatchObject({ aberto: false, motivo: 'inacessivel', caminho: '\\\\PC-DESLIGADO\\JR\\jr-orcamentos.db' })
    expect(abrir).not.toHaveBeenCalled()
  })

  test('banco configurado ausente: inacessível e nada é criado', async () => {
    const c = join(dir, 'sumiu', 'x.db')
    gravarConfigLocal(dir, { caminhoBanco: c, pastaBackup: null, backupAutomatico: false })
    const r = await abrirParaUso(dir)
    expect(r.estado).toMatchObject({ aberto: false, motivo: 'inacessivel' })
    expect(existsSync(join(dir, 'sumiu'))).toBe(false)
  })

  test('primeira execução (sem config) cria o banco padrão; depois abre o configurado', async () => {
    const r = await abrirParaUso(dir)
    try { expect(r.estado).toEqual({ aberto: true, caminho: join(dir, 'jr-orcamentos.db') }) } finally { r.db?.close() }
    const outro = join(dir, 'outro'); mkdirSync(outro)
    abrirBanco(join(outro, 'b.db'), { criar: true }).close()
    gravarConfigLocal(dir, { caminhoBanco: join(outro, 'b.db'), pastaBackup: null, backupAutomatico: false })
    const r2 = await abrirParaUso(dir)
    try { expect(r2.estado).toEqual({ aberto: true, caminho: join(outro, 'b.db') }) } finally { r2.db?.close() }
  })
})
