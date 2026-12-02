import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { basename, extname, isAbsolute, join, relative, resolve } from 'path'
import type Database from 'better-sqlite3'
import type { EstadoBanco } from '@shared/api'
import { ehOs, formatarOs, nomeArquivoPdf } from '@shared/orcamento'
import { csvRelatorio, montarRelatorio, periodoDoMes } from '@shared/relatorios'
import type { Periodo } from '@shared/relatorios'
import { criarBancoNovo, fazerBackup, restaurar, ultimoBackup, validarBancoDoPrograma } from './backup'
import { verificarAcesso } from './alcance'
import type { Acesso } from './alcance'
import type { Repositorio } from './db/repositorio'
import type { Handle } from './ipc'
import { gravarConfigLocal, lerConfigLocal, lerConfigLocalChecada, pastaBackupPadrao } from './local'

export interface DepsSistema {
  pastaBanco: string
  repo: Repositorio
  /** `hash` da rota do renderer, ex.: `pdf-cliente=5`. */
  gerarPdf(hash: string): Promise<Buffer>
  perguntarOndeSalvar(nomeSugerido: string): Promise<string | null>
  escolherArquivo(): Promise<string | null>
  abrirUrl(url: string): Promise<void>
  abrirCaminho(caminho: string): Promise<void>
  /** Sobe o servidor da ficha de camisetas (só na primeira chamada) e devolve onde ele escuta. */
  servidorFicha(): Promise<{ porta: number; token: string }>
}

const dois = (n: number): string => String(n).padStart(2, '0')

/** Anexos que entram nos PDFs (PDF, Corel etc. ficam só como anexo). */
export const TIPOS_IMAGEM: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
}

export function carimbo(d: Date): string {
  return `${d.getFullYear()}${dois(d.getMonth() + 1)}${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}${dois(d.getSeconds())}`
}

/** Caminho de rede (UNC): abrir fora da pasta do banco pode vazar credenciais NTLM. */
const rede = (c: string): boolean => /^[\\/]{2}/.test(c)

/** Dentro da pasta do banco (sem sair com `..`)? */
export function dentro(base: string, alvo: string): boolean {
  const r = relative(base, alvo)
  return r !== '' && !r.startsWith('..') && !isAbsolute(r)
}

/** Período vindo do renderer: duas datas AAAA-MM-DD reais, de <= até (entra na rota do PDF, então nada além disso passa). */
export function periodoValido(p: unknown): Periodo {
  const o = (p ?? {}) as { de?: unknown; ate?: unknown }
  const dia = (v: unknown): string => {
    const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null
    const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
    if (!m || !d || d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) throw new Error('Período inválido')
    return v as string
  }
  const de = dia(o.de)
  const ate = dia(o.ate)
  if (de > ate) throw new Error('Período inválido')
  return { de, ate }
}

/** `AAAA-MM` quando o período é um mês inteiro, senão `<de> a <até>`. */
export function sufixoPeriodo(p: Periodo): string {
  const [a, m] = p.de.split('-').map(Number)
  const mes = periodoDoMes(a, m)
  return p.de === mes.de && p.ate === mes.ate ? p.de.slice(0, 7) : `${p.de} a ${p.ate}`
}

/** Registra os canais `sistema:<método>` (o `pdfPronto` é tratado à parte, por ipcMain.on). */
export function registrarSistema(deps: DepsSistema, handle: Handle): void {
  handle('sistema:salvarPdfCliente', (orcamentoId: number) =>
    tentar(async () => {
      const nome = nomeArquivoPdf(deps.repo.lerOrcamento(orcamentoId))
      const destino = await deps.perguntarOndeSalvar(nome)
      if (destino === null) return null
      const pdf = await deps.gerarPdf(`pdf-cliente=${orcamentoId}`)
      writeFileSync(destino, pdf)
      return destino
    }))

  handle('sistema:salvarPdfInterno', (orcamentoId: number) =>
    tentar(async () => {
      const o = deps.repo.lerOrcamento(orcamentoId)
      const destino = await deps.perguntarOndeSalvar(`${ehOs(o.status) ? 'OS' : 'Orçamento'} ${formatarOs(o.os as number)} - interno.pdf`)
      if (destino === null) return null
      const pdf = await deps.gerarPdf(`pdf-interno=${orcamentoId}`)
      writeFileSync(destino, pdf)
      await deps.abrirCaminho(destino)
      return destino
    }))

  /** Pergunta onde salvar, gera o conteúdo, grava e abre o arquivo. null = cancelou. */
  async function salvarEAbrir(nome: string, conteudo: () => Promise<Buffer | string>): Promise<string | null> {
    const destino = await deps.perguntarOndeSalvar(nome)
    if (destino === null) return null
    writeFileSync(destino, await conteudo())
    await deps.abrirCaminho(destino)
    return destino
  }

  handle('sistema:salvarPdfMes', (periodo: unknown) =>
    tentar(async () => {
      const p = periodoValido(periodo)
      return salvarEAbrir(`Controle JR ${sufixoPeriodo(p)}.pdf`, () => deps.gerarPdf(`pdf-mes=${p.de},${p.ate}`))
    }))

  handle('sistema:salvarPdfRelatorio', (periodo: unknown) =>
    tentar(async () => {
      const p = periodoValido(periodo)
      return salvarEAbrir(`Relatório JR ${sufixoPeriodo(p)}.pdf`, () => deps.gerarPdf(`pdf-relatorio=${p.de},${p.ate}`))
    }))

  handle('sistema:salvarCsv', (periodo: unknown) =>
    tentar(async () => {
      const p = periodoValido(periodo)
      return salvarEAbrir(`Relatório JR ${sufixoPeriodo(p)}.csv`, async () => csvRelatorio(montarRelatorio(deps.repo.dadosRelatorio(p))))
    }))

  handle('sistema:abrirWhatsapp', (url: unknown) =>
    tentar(async () => {
      let u: URL | null = null
      try { u = typeof url === 'string' ? new URL(url) : null } catch { u = null }
      if (!u || u.protocol !== 'https:' || u.hostname !== 'wa.me' || u.username || u.password || u.port !== '') {
        throw new Error('Endereço do WhatsApp inválido')
      }
      await deps.abrirUrl(u.href)
    }))

  handle('sistema:escolherAnexo', () =>
    tentar(async () => {
      const origem = await deps.escolherArquivo()
      if (origem === null) return null
      const pasta = join(deps.pastaBanco, 'anexos')
      mkdirSync(pasta, { recursive: true })
      const final = `${carimbo(new Date())}-${basename(origem)}`
      copyFileSync(origem, join(pasta, final))
      return `anexos/${final}`
    }))

  handle('sistema:lerAnexoImagem', (caminho: unknown) =>
    tentar(async () => {
      if (typeof caminho !== 'string' || caminho === '' || isAbsolute(caminho)) throw new Error('Caminho inválido')
      const base = resolve(deps.pastaBanco)
      const alvo = resolve(base, caminho)
      if (!dentro(join(base, 'anexos'), alvo)) throw new Error('Só é possível ler anexos')
      const tipo = TIPOS_IMAGEM[extname(alvo).toLowerCase()]
      if (!tipo || !existsSync(alvo)) return null
      return `data:${tipo};base64,${readFileSync(alvo).toString('base64')}`
    }))

  handle('sistema:abrirFicha', (orcamentoId: unknown) =>
    tentar(async () => {
      if (typeof orcamentoId !== 'number' || !Number.isInteger(orcamentoId)) throw new Error('Orçamento inválido')
      deps.repo.lerOrcamento(orcamentoId) // lança "Orçamento não encontrado"
      const { porta, token } = await deps.servidorFicha()
      await deps.abrirUrl(`http://127.0.0.1:${porta}/ficha/${orcamentoId}?t=${token}`)
    }))

  handle('sistema:abrirArquivo', (caminho: unknown) =>
    tentar(async () => {
      if (typeof caminho !== 'string' || caminho === '') throw new Error('Caminho inválido')
      const base = resolve(deps.pastaBanco)
      const alvo = isAbsolute(caminho) ? resolve(caminho) : resolve(base, caminho)
      const permitido = dentro(join(base, 'anexos'), alvo) || (isAbsolute(caminho) && !rede(caminho) && /\.pdf$/i.test(alvo))
      if (!permitido) throw new Error('Só é possível abrir anexos e PDFs')
      // o anexo pode ter vindo do celular: programa ou script nunca é aberto pelo Windows
      if (/\.(exe|com|bat|cmd|msi|msp|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|scr|lnk|hta|jar|reg|cpl|pif|url)$/i.test(alvo)) throw new Error('Este tipo de arquivo não pode ser aberto pelo programa')
      await deps.abrirCaminho(alvo)
    }))
}

export interface DepsBanco {
  /** Pasta de dados do programa neste computador (onde fica config-local.json). */
  userData: string
  documentos: string
  /** null = o banco não abriu. */
  db: Database.Database | null
  /** Pode ser uma promessa: o banco abre depois da janela. */
  estado: EstadoBanco | Promise<EstadoBanco>
  /** Confere (com limite de tempo) se um caminho de rede responde. Padrão: 8 s. */
  acessar?: (caminho: string) => Promise<Acesso>
  escolherArquivoBanco(): Promise<string | null>
  escolherPasta(titulo: string): Promise<string | null>
  escolherBackup(pasta: string): Promise<string | null>
  confirmar(texto: string): Promise<boolean>
  /** Reabre o programa (os canais ficam presos ao banco aberto na partida). */
  reiniciar(): void
  abrirCaminho(caminho: string): Promise<void>
}

export { mensagemErroBanco } from './abertura'

/** DD/MM/AAAA HH:mm do backup: pelo nome do arquivo, senão pela data de modificação. */
export function dataDoBackup(arquivo: string): string {
  const m = /^jr-orcamentos (\d{4})-(\d{2})-(\d{2}) (\d{2})(\d{2})/.exec(basename(arquivo))
  if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`
  const d = statSync(arquivo).mtime
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`
}

/** Canais `sistema:` do banco deste computador: escolher/criar banco, backup e restauração. */
export function registrarBanco(deps: DepsBanco, handle: Handle): void {
  const local = (): ReturnType<typeof lerConfigLocal> => lerConfigLocal(deps.userData)
  const pastaBackup = (): string => local().pastaBackup ?? pastaBackupPadrao(deps.documentos)
  const acesso = (c: string): Promise<Acesso> => (deps.acessar ?? ((x: string) => verificarAcesso(x)))(c)
  /** Antes de qualquer leitura síncrona: o caminho de rede precisa responder. */
  const exigir = async (c: string): Promise<void> => {
    if ((await acesso(c)) === 'tempo') throw new Error(`Não foi possível acessar ${c}. Verifique se o computador onde fica está ligado e na rede.`)
  }
  /** Grava o caminho do banco mantendo o resto; se a configuração estava danificada (padrões), pede para conferir o backup. */
  const gravarCaminho = (caminho: string): void => {
    const { config, danificada } = lerConfigLocalChecada(deps.userData)
    gravarConfigLocal(deps.userData, { ...config, caminhoBanco: caminho, ...(danificada ? { revisarBackup: true } : {}) })
  }
  const comBanco = (): Database.Database => { if (!deps.db) throw new Error('Banco de dados indisponível'); return deps.db }

  handle('sistema:estadoBanco', () => tentar(async () => deps.estado))

  handle('sistema:tentarDeNovo', () => tentar(async () => { deps.reiniciar() }))
  handle('sistema:bancoAlcancavel', () => tentar(async () => (await acesso((await deps.estado).caminho)) === 'ok'))

  handle('sistema:escolherBanco', () =>
    tentar(async () => {
      const arquivo = await deps.escolherArquivoBanco()
      if (arquivo === null) return null
      await exigir(arquivo)
      validarBancoDoPrograma(arquivo)
      gravarCaminho(arquivo)
      deps.reiniciar()
      return arquivo
    }))

  handle('sistema:criarBanco', () =>
    tentar(async () => {
      const db = comBanco()
      const pasta = await deps.escolherPasta('Pasta para o banco novo')
      if (pasta === null) return null
      await exigir(pasta)
      const destino = join(pasta, 'jr-orcamentos.db')
      if (existsSync(destino)) throw new Error('Já existe um banco nesta pasta')
      await criarBancoNovo(db, destino)
      gravarCaminho(destino)
      deps.reiniciar()
      return destino
    }))

  handle('sistema:infoBanco', () =>
    tentar(async () => {
      const c = local()
      const pasta = c.pastaBackup ?? pastaBackupPadrao(deps.documentos)
      const responde = (await acesso(pasta)) !== 'tempo' // pasta de rede fora do ar: sem "último backup", mas a tela abre
      return { caminho: (await deps.estado).caminho, pastaBackup: pasta, backupAutomatico: c.backupAutomatico, ...(c.revisarBackup ? { revisarBackup: true } : {}), ultimoBackup: responde ? ultimoBackup(pasta)?.quando.toISOString() ?? null : null }
    }))

  handle('sistema:definirBackup', (c: unknown) =>
    tentar(async () => {
      const o = (c ?? {}) as { pastaBackup?: unknown; backupAutomatico?: unknown }
      if (o.pastaBackup !== undefined && (typeof o.pastaBackup !== 'string' || o.pastaBackup.trim() === '')) throw new Error('Pasta de backup inválida')
      if (o.backupAutomatico !== undefined && typeof o.backupAutomatico !== 'boolean') throw new Error('Opção de backup automático inválida')
      const atual = local()
      const { revisarBackup: _conferido, ...restante } = atual // salvar o backup é a conferência pedida
      gravarConfigLocal(deps.userData, {
        ...restante,
        pastaBackup: o.pastaBackup !== undefined ? (o.pastaBackup as string) : atual.pastaBackup,
        backupAutomatico: o.backupAutomatico !== undefined ? (o.backupAutomatico as boolean) : atual.backupAutomatico,
      })
    }))

  handle('sistema:escolherPastaBackup', () => tentar(() => deps.escolherPasta('Pasta dos backups')))

  handle('sistema:fazerBackupAgora', () => tentar(async () => { const pasta = pastaBackup(); await exigir(pasta); return fazerBackup(comBanco(), pasta, 'manual') }))

  handle('sistema:abrirPastaBackup', () =>
    tentar(async () => {
      const pasta = pastaBackup()
      await exigir(pasta)
      mkdirSync(pasta, { recursive: true })
      await deps.abrirCaminho(pasta)
    }))

  handle('sistema:restaurarBackup', () =>
    tentar(async () => {
      const db = comBanco()
      const pasta = pastaBackup()
      await exigir(pasta)
      const arquivo = await deps.escolherBackup(pasta)
      if (arquivo === null) return false
      await exigir(arquivo)
      validarBancoDoPrograma(arquivo)
      const ok = await deps.confirmar(`Isto substitui todos os dados atuais pelos do backup de ${dataDoBackup(arquivo)}. Feche o programa nos outros computadores antes.`)
      if (!ok) return false
      await restaurar(db, (await deps.estado).caminho, arquivo, pasta)
      deps.reiniciar()
      return true
    }))
}

async function tentar<T>(fn: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; erro: string }> {
  try {
    return { ok: true, valor: await fn() }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) }
  }
}
