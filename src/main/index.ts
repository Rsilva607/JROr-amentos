import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { dirname, join } from 'path'
import type Database from 'better-sqlite3'
import type { EstadoBanco } from '@shared/api'
import { backupAutomatico, backupSincrono } from './backup'
import { ErroBanco, abrirBanco } from './db/abrir'
import { Repositorio } from './db/repositorio'
import { registrarIpc, registrarIpcIndisponivel } from './ipc'
import { caminhoPadraoBanco, lerConfigLocal, pastaBackupPadrao } from './local'
import { mensagemErroBanco, registrarBanco, registrarSistema } from './sistema'
import { gerarPdfCliente } from './pdf'

let db: Database.Database | null = null
let temporizador: NodeJS.Timeout | null = null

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
      type: 'warning', title: 'JR Orçamentos', message: 'Há alterações não salvas neste orçamento. Sair mesmo assim?',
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

/** Backup automático (se ligado neste computador): ao abrir e a cada hora, uma vez por dia. */
function agendarBackupAutomatico(banco: Database.Database): void {
  const rodar = (): void => {
    const c = lerConfigLocal(app.getPath('userData'))
    if (!c.backupAutomatico) return
    void backupAutomatico(banco, c.pastaBackup ?? pastaBackupPadrao(app.getPath('documents')), avisarRenderer)
  }
  rodar()
  temporizador = setInterval(rodar, 60 * 60 * 1000)
}

function iniciar(): void {
  const userData = app.getPath('userData')
  const config = lerConfigLocal(userData)
  const caminho = config.caminhoBanco ?? caminhoPadraoBanco(userData)
  const handle = (canal: string, fn: (...a: any[]) => any): void => { ipcMain.handle(canal, (_evt, ...a) => fn(...a)) } // eslint-disable-line @typescript-eslint/no-explicit-any
  let estado: EstadoBanco = { aberto: true, caminho }
  try {
    db = abrirBanco(caminho, {
      // Só a primeira execução (sem configuração) cria o arquivo; um caminho configurado ausente é erro, nunca um banco vazio.
      criar: config.caminhoBanco === null,
      antesDeMigrar: (d) => {
        const ladoDoBanco = dirname(caminho)
        try { backupSincrono(d, config.pastaBackup ?? ladoDoBanco, 'antes-de-atualizar') } catch (e) {
          if (config.pastaBackup === null) throw e
          backupSincrono(d, ladoDoBanco, 'antes-de-atualizar') // pasta escolhida não aceita gravação: ao lado do banco
        }
      }
    })
  } catch (e) {
    if (!(e instanceof ErroBanco)) {
      dialog.showErrorBox('JR Orçamentos', `Não foi possível abrir o banco de dados: ${caminho} — ${e instanceof Error ? e.message : String(e)}`)
      app.quit()
      return
    }
    estado = { aberto: false, caminho, motivo: e.motivo, mensagem: mensagemErroBanco(e.motivo, caminho) }
  }

  registrarBanco({
    userData, documentos: app.getPath('documents'), db, estado,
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

  if (db) {
    const repo = new Repositorio(db)
    registrarIpc(repo, handle)
    registrarSistema({
      pastaBanco: dirname(caminho),
      repo,
      gerarPdf: gerarPdfCliente,
      perguntarOndeSalvar: async (nome) => {
        const r = await dialog.showSaveDialog({ defaultPath: join(app.getPath('documents'), nome), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
        return r.canceled || !r.filePath ? null : r.filePath
      },
      escolherArquivo: async () => {
        const r = await dialog.showOpenDialog({ properties: ['openFile'] })
        return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
      },
      abrirUrl: (url) => shell.openExternal(url),
      abrirCaminho: async (c) => { const erro = await shell.openPath(c); if (erro) throw new Error(erro) }
    }, handle)
  } else {
    registrarIpcIndisponivel(handle)
  }
  createWindow()
  if (db) agendarBackupAutomatico(db)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  if (temporizador) clearInterval(temporizador)
  db?.close()
  db = null
})
