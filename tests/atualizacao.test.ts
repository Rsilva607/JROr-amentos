import { afterEach, beforeEach, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import { acharAtualizacao, assinaturaConfere, podeGravar } from '../src/main/atualizacao'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jr-atualizacao-')) })
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })
const criar = (...nomes: string[]): void => { for (const n of nomes) writeFileSync(join(dir, n), '') }

test('acha o instalador mais novo que a versão atual, comparando número a número', async () => {
  criar('JR Orçamentos Setup 1.0.9.exe', 'JR Orçamentos Setup 1.0.13.exe', 'JR Orçamentos Setup 1.0.11.exe', 'leia-me.txt', 'JR Orçamentos Setup 1.0.20.exe.part')
  expect(await acharAtualizacao(dir, '1.0.12')).toEqual({ arquivo: join(dir, 'JR Orçamentos Setup 1.0.13.exe'), versao: '1.0.13' })
})

test('nada novo: mesma versão, versão antiga ou pasta que não existe', async () => {
  criar('JR Orçamentos Setup 1.0.12.exe', 'JR Orçamentos Setup 1.0.3.exe')
  expect(await acharAtualizacao(dir, '1.0.12')).toBeNull()
  expect(await acharAtualizacao(join(dir, 'nao-existe'), '1.0.12')).toBeNull()
})

test('aceita o nome com o ç decomposto (como alguns compartilhamentos devolvem)', async () => {
  criar('JR Orçamentos Setup 2.0.0.exe')
  expect((await acharAtualizacao(dir, '1.0.12'))?.versao).toBe('2.0.0')
})

test('assinatura: só aceita o instalador assinado pela chave certa e sem alteração', async () => {
  // igual ao assinar-instalador.mjs: SHA-256 do conteúdo + nome do arquivo
  const assinar = (dados: string, nome: string, chave: KeyObject): string =>
    sign(null, Buffer.concat([createHash('sha256').update(dados).digest(), Buffer.from(nome)]), chave).toString('base64')
  const jr = generateKeyPairSync('ed25519')
  const outro = generateKeyPairSync('ed25519')
  const pub = jr.publicKey.export({ type: 'spki', format: 'pem' }) as string
  const exe = join(dir, 'setup.exe')
  const nome = 'JR Orçamentos Setup 1.0.13.exe'
  writeFileSync(exe, 'instalador de verdade')
  expect(await assinaturaConfere(exe, nome, assinar('instalador de verdade', nome, jr.privateKey), pub)).toBe(true)
  expect(await assinaturaConfere(exe, nome, assinar('instalador de verdade', nome, outro.privateKey), pub)).toBe(false)
  // instalador antigo e legítimo renomeado como versão nova: recusado
  expect(await assinaturaConfere(exe, 'JR Orçamentos Setup 9.9.9.exe', assinar('instalador de verdade', nome, jr.privateKey), pub)).toBe(false)
  writeFileSync(exe, 'instalador trocado')
  expect(await assinaturaConfere(exe, nome, assinar('instalador de verdade', nome, jr.privateKey), pub)).toBe(false)
  expect(await assinaturaConfere(exe, nome, 'lixo', pub)).toBe(false)
  // a chave embutida no programa recusa uma assinatura feita com outra chave
  expect(await assinaturaConfere(exe, nome, assinar('instalador trocado', nome, outro.privateKey))).toBe(false)
})

test('podeGravar: pasta comum sim, pasta inexistente não', async () => {
  expect(await podeGravar(dir)).toBe(true)
  expect(await podeGravar(join(dir, 'nao-existe'))).toBe(false)
})
