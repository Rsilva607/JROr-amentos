import { promises as fsp } from 'node:fs'

export type Acesso = 'ok' | 'ausente' | 'tempo'
export interface FsAcesso { access(caminho: string): Promise<void> }

export const LIMITE_REDE_MS = 8000

/**
 * Confere, sem travar o programa, se um caminho (talvez numa pasta de rede) responde.
 * 'ok' = existe; 'ausente' = a rede respondeu que não existe; 'tempo' = não respondeu no limite ou deu outro erro
 * (computador desligado, rede fora). As chamadas síncronas (existsSync, new Database...) só devem vir depois de 'ok'.
 */
export function verificarAcesso(caminho: string, ms: number = LIMITE_REDE_MS, fs: FsAcesso = fsp): Promise<Acesso> {
  return new Promise<Acesso>((resolve) => {
    const timer = setTimeout(() => resolve('tempo'), ms)
    fs.access(caminho).then(
      () => { clearTimeout(timer); resolve('ok') },
      (e: unknown) => {
        clearTimeout(timer)
        const codigo = (e as { code?: unknown } | null)?.code
        resolve(codigo === 'ENOENT' || codigo === 'ENOTDIR' ? 'ausente' : 'tempo')
      }
    )
  })
}

export const alcancavel = async (caminho: string, ms: number = LIMITE_REDE_MS, fs?: FsAcesso): Promise<boolean> =>
  (await verificarAcesso(caminho, ms, fs)) === 'ok'
