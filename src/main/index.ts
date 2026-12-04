import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { basename, dirname, join } from 'path'
import { existsSync, readFileSync } from 'fs'
import { copyFile, readFile } from 'fs/promises'
import { spawn } from 'child_process'
import { acharAtualizacao, assinaturaConfere, podeGravar } from './atualizacao'
import type Database from 'better-sqlite3'
import { abrirParaUso } from './abertura'
import { verificarAcesso } from './alcance'
import { backupAutomatico } from './backup'
import { Repositorio } from './db/repositorio'
import { registrarIpc, registrarIpcIndisponivel } from './ipc'
import { lerConfigLocal, pastaBackupPadrao } from './local'
import { registrarBanco, registrarSistema } from './sistema'
import { gerarPdf } from './pdf'
import { iniciarServidorFicha } from './ficha-servidor'
import { criarCelular, registrarCelular } from './celular'
import type { ServidorFicha } from './ficha-servidor'
import paginaFicha from './ficha/ficha.html?raw'
import lerWhatsJs from './ficha/ler-whats.js?raw'
import fonteRubik from './ficha/Rubik.ttf?asset'
import logoFicha from '../renderer/src/assets/logo-jr-escuro.png?asset'
import ponteCelular from './celular/ponte.js?raw'
import entrarCelular from './celular/entrar.html?raw'

let db: Database.Database | null = null
/** Servidor da ficha de camisetas: sobe no primeiro clique em "Ficha de camisetas" e fecha com o programa. */
let servidorFicha: Promise<ServidorFicha> | null = null
let temporizador: NodeJS.Timeout | null = null
/** Acesso pelo celular (Wi-Fi da loja), quando ligado em Configurações. */
let celular: ReturnType<typeof criarCelular> | null = null

let janela: BrowserWindow | null = null

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'JR Orçamentos',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false
    }
  })

  janela = win
  let alteracoes = false
  const ouvinte = (e: Electron.IpcMainEvent, sujo: unknown): void => { if (e.sender === win.webContents) alteracoes = sujo === true }
  ipcMain.on('sistema:definirAlteracoes', ouvinte)
  win.on('close', (e) => {
    if (!alteracoes) return
    const escolha = dialog.showMessageBoxSync(win, {
      type: 'warning', title: 'JR Orçamentos', message: 'Há alterações não salvas. Sair mesmo assim?',
      buttons: ['Sair sem salvar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
    })
    if (escolha === 1) e.preventDefault()
  })
  win.on('closed', () => { ipcMain.removeListener('sistema:definirAlteracoes', ouvinte); if (janela === win) janela = null })

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Até a versão de desenvolvimento os dados ficavam em a pasta jr-orcamentos em AppData/Roaming (nome do pacote). O nome de exibição agora é
// "JR Orçamentos", que mudaria a pasta e deixaria o banco e a configuração deste computador para trás: se a pasta antiga
// tem dados e a nova ainda não, continuamos usando a antiga. Instalações novas usam a pasta JR Orçamentos em AppData/Roaming.
const pastaAntiga = join(app.getPath('appData'), 'jr-orcamentos')
if (!app.commandLine.hasSwitch('user-data-dir') && !existsSync(join(app.getPath('userData'), 'jr-orcamentos.db')) && !existsSync(join(app.getPath('userData'), 'config-local.json')) &&
    (existsSync(join(pastaAntiga, 'jr-orcamentos.db')) || existsSync(join(pastaAntiga, 'config-local.json')))) {
  app.setPath('userData', pastaAntiga)
}

// Uma instância por computador: duas abrindo o mesmo arquivo recém-criado disputariam a migração.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!janela) return
    if (janela.isMinimized()) janela.restore()
    janela.focus()
  })
  app.whenReady().then(iniciar).catch((e) => {
    dialog.showErrorBox('JR Orçamentos', `Não foi possível iniciar: ${e instanceof Error ? e.message : String(e)}`)
    app.quit()
  })
}

// Barra de título e controles nativos acompanham o tema escolhido em Configurações > Aparência.
ipcMain.on('sistema:definirTema', (_e, tema: unknown) => {
  nativeTheme.themeSource = tema === 'escuro' ? 'dark' : tema === 'claro' ? 'light' : 'system'
})

function estaticosFicha(): Record<string, { tipo: string; conteudo: Buffer | string }> {
  return {
    'ler-whats.js': { tipo: 'text/javascript; charset=utf-8', conteudo: lerWhatsJs },
    'Rubik.ttf': { tipo: 'font/ttf', conteudo: readFileSync(fonteRubik) },
    'logo-jr.png': { tipo: 'image/png', conteudo: readFileSync(logoFicha) },
  }
}

function reiniciar(): void {
  app.relaunch()
  app.exit(0)
}

function avisarRenderer(texto: string): void {
  const alvo = janela?.webContents
  if (!alvo || alvo.isDestroyed()) return
  if (alvo.isLoading()) alvo.once('did-finish-load', () => setTimeout(() => { if (!alvo.isDestroyed()) alvo.send('sistema:aviso', texto) }, 1500))
  else alvo.send('sistema:aviso', texto)
}

/** Backup automático (se ligado neste computador): ao abrir e a cada hora, uma vez por dia. Nunca trava nem lança. */
function agendarBackupAutomatico(banco: Database.Database): void {
  let rodando = false
  const rodar = async (): Promise<void> => {
    if (rodando) return
    rodando = true
    try {
      const c = lerConfigLocal(app.getPath('userData'))
      if (!c.backupAutomatico) return
      const pasta = c.pastaBackup ?? pastaBackupPadrao(app.getPath('documents'))
      // Pasta de rede fora do ar: pula esta rodada em vez de travar o programa nas leituras síncronas.
      if ((await verificarAcesso(pasta)) === 'tempo') { avisarRenderer(`Backup automático não feito: a pasta ${pasta} não respondeu.`); return }
      await backupAutomatico(banco, pasta, avisarRenderer)
    } finally { rodando = false }
  }
  void rodar()
  temporizador = setInterval(() => { void rodar() }, 60 * 60 * 1000)
}

/**
 * Atualização pela rede: um instalador mais novo na pasta "atualizacao", ao lado do banco, com a assinatura da JR
 * (.sig ao lado), vira a pergunta "Atualizar agora?". Sim: copia para a pasta temporária, confere a assinatura na
 * cópia (que ninguém mais troca) e, quando o programa termina de fechar, roda o instalador em silêncio; ele reabre
 * o programa (--force-run). Se o fechamento for cancelado, nada é instalado.
 */
async function oferecerAtualizacao(pasta: string): Promise<void> {
  const nova = await acharAtualizacao(pasta, app.getVersion())
  if (!nova || !janela) return
  const assinatura = await readFile(`${nova.arquivo}.sig`, 'utf8').catch(() => null)
  if (assinatura === null) return // instalador sem assinatura: não é oferecido
  const r = await dialog.showMessageBox(janela, {
    type: 'info', title: 'JR Orçamentos', message: `Versão nova disponível: ${nova.versao}`,
    detail: `Você está na ${app.getVersion()}. O programa fecha, instala a versão nova e abre de novo sozinho (cerca de 1 minuto). O Windows pode pedir permissão.`,
    buttons: ['Atualizar agora', 'Depois'], defaultId: 0, cancelId: 1, noLink: true,
  })
  if (r.response !== 0) return
  avisarRenderer('Copiando a atualização…')
  const local = join(app.getPath('temp'), basename(nova.arquivo))
  try { await copyFile(nova.arquivo, local) } catch (e) {
    dialog.showErrorBox('JR Orçamentos', `Não foi possível copiar a atualização: ${e instanceof Error ? e.message : String(e)}`)
    return
  }
  if (!(await assinaturaConfere(local, basename(nova.arquivo), assinatura))) {
    dialog.showErrorBox('JR Orçamentos', `A atualização ${nova.versao} não foi instalada: o arquivo na pasta da rede não é um instalador assinado pela JR. Avise quem cuida do programa.`)
    return
  }
  // Instalado em Arquivos de Programas: o instalador precisa de administrador, pedido pelo elevate.exe que vem junto.
  const elevar = !(await podeGravar(dirname(process.execPath)))
  const args = ['--updated', '/S', '--force-run']
  app.once('will-quit', () => {
    const [cmd, a] = elevar ? [join(process.resourcesPath, 'elevate.exe'), [local, ...args]] : [local, args]
    spawn(cmd, a, { detached: true, stdio: 'ignore' }).unref()
  })
  app.quit()
}

function iniciar(): void {
  const userData = app.getPath('userData')
  const canais = new Map<string, (...a: unknown[]) => unknown>() // os mesmos canais servem a janela e o celular
  const handle = (canal: string, fn: (...a: any[]) => any): void => { canais.set(canal, fn); ipcMain.handle(canal, (_evt, ...a) => fn(...a)) } // eslint-disable-line @typescript-eslint/no-explicit-any

  // A janela abre já, com "Abrindo o banco de dados…"; o banco abre depois (rede lenta não trava mais o programa).
  const abertura = abrirParaUso(userData).then((r) => {
    db = r.db
    if (db) {
      const repo = new Repositorio(db)
      registrarIpc(repo, handle)
      registrarSistema({
        pastaBanco: dirname(r.estado.caminho),
        repo,
        gerarPdf,
        perguntarOndeSalvar: async (nome) => {
          const r2 = await dialog.showSaveDialog({ defaultPath: join(app.getPath('documents'), nome), filters: [/\.csv$/i.test(nome) ? { name: 'Planilha (CSV)', extensions: ['csv'] } : { name: 'PDF', extensions: ['pdf'] }] })
          return r2.canceled || !r2.filePath ? null : r2.filePath
        },
        escolherArquivo: async () => {
          const r2 = await dialog.showOpenDialog({ properties: ['openFile'] })
          return r2.canceled || r2.filePaths.length === 0 ? null : r2.filePaths[0]
        },
        abrirUrl: (url) => shell.openExternal(url),
        abrirCaminho: async (c) => { const erro = await shell.openPath(c); if (erro) throw new Error(erro) },
        servidorFicha: () => {
          servidorFicha ??= iniciarServidorFicha({
            repo, pastaBanco: dirname(r.estado.caminho), pagina: paginaFicha,
            estaticos: estaticosFicha(),
          }).catch((e) => { servidorFicha = null; throw e })
          return servidorFicha
        },
      }, handle)
      celular = criarCelular({
        userData, repo, pastaBanco: dirname(r.estado.caminho), pastaRenderer: join(__dirname, '../renderer'),
        ponte: ponteCelular, paginaEntrar: entrarCelular, canal: (n) => canais.get(n), gerarPdf,
        ficha: { pagina: paginaFicha, estaticos: estaticosFicha() },
        // só para testar com o programa instalado aberto ao lado (a porta 8130 já estaria em uso)
        ...(process.env['JR_PORTA_CELULAR'] ? { porta: Number(process.env['JR_PORTA_CELULAR']) } : {}),
      })
      registrarCelular(celular, userData, handle)
      void celular.aplicar()
      agendarBackupAutomatico(db)
      if (app.isPackaged) void oferecerAtualizacao(join(dirname(r.estado.caminho), 'atualizacao')).catch(() => { /* sem atualização desta vez */ })
      if (lerConfigLocal(userData).revisarBackup) avisarRenderer('A configuração deste computador foi refeita. Confira a pasta de backup e o backup automático em Configurações.')
    } else {
      registrarIpcIndisponivel(handle)
    }
    return r.estado
  })
  abertura.catch((e) => {
    dialog.showErrorBox('JR Orçamentos', `Não foi possível abrir o banco de dados: ${e instanceof Error ? e.message : String(e)}`)
    app.quit()
  })

  registrarBanco({
    userData, documentos: app.getPath('documents'),
    get db() { return db },
    estado: abertura,
    escolherArquivoBanco: async () => {
      const r = await dialog.showOpenDialog({ title: 'Escolher o banco de dados', properties: ['openFile'], filters: [{ name: 'Banco do JR Orçamentos', extensions: ['db'] }] })
      return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
    },
    escolherPasta: async (titulo) => {
      const r = await dialog.showOpenDialog({ title: titulo, properties: ['openDirectory', 'createDirectory'] })
      return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
    },
    escolherBackup: async (pasta) => {
      const r = await dialog.showOpenDialog({ title: 'Escolher o backup', defaultPath: pasta, properties: ['openFile'], filters: [{ name: 'Backup do JR Orçamentos', extensions: ['db'] }] })
      return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
    },
    confirmar: async (texto) => {
      const r = await dialog.showMessageBox({ type: 'warning', title: 'Restaurar backup', message: texto, buttons: ['Restaurar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true })
      return r.response === 0
    },
    reiniciar,
    abrirCaminho: async (c) => { const erro = await shell.openPath(c); if (erro) throw new Error(erro) }
  }, handle)

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  if (temporizador) clearInterval(temporizador)
  void servidorFicha?.then((s) => s.fechar()).catch(() => { /* não subiu: nada a fechar */ })
  void celular?.fechar()
  db?.close()
  db = null
})
