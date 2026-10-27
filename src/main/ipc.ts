import type { Cadastro } from '@shared/motor/tipos'
import { calcularItem } from '@shared/motor/item'
import { METODOS_LEITURA, METODOS_REPO } from '@shared/api'
import type { Resposta } from '@shared/api'
import type { Repositorio } from './db/repositorio'

type Handle = (canal: string, fn: (...args: any[]) => any) => void // eslint-disable-line @typescript-eslint/no-explicit-any

function resposta<T>(fn: () => T): Resposta<T> {
  try {
    return { ok: true, valor: fn() }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) }
  }
}

/** Registra um canal `repo:<método>` por método do Repositorio, mais `motor:calcularItem`. */
export function registrarIpc(repo: Repositorio, handle: Handle): void {
  let cache: Cadastro | null = null
  const cadastro = (): Cadastro => (cache ??= repo.carregarCadastro())

  for (const nome of METODOS_REPO) {
    const leitura = METODOS_LEITURA.includes(nome)
    handle('repo:' + nome, (...args: unknown[]) =>
      resposta(() => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return (repo[nome] as (...a: any[]) => unknown)(...args)
        } finally {
          if (!leitura) cache = null
        }
      }))
  }

  handle('motor:calcularItem', (e) => resposta(() => calcularItem(e, cadastro())))
}
