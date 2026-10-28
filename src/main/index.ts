import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { dirname, join } from 'path'
import type Database from 'better-sqlite3'
import { abrirBanco } from './db/abrir'
import { Repositorio } from './db/repositorio'
import { registrarIpc } from './ipc'
import { registrarSistema } from './sistema'
import { gerarPdfCliente } from './pdf'

let db: Database.Database | null = null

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

function iniciar(): void {
  const caminho = join(app.getPath('userData'), 'jr-orcamentos.db')
  try {
    db = abrirBanco(caminho, { criar: true })
  } catch (e) {
    dialog.showErrorBox('JR Orçamentos', `Não foi possível abrir o banco de dados: ${caminho} — ${e instanceof Error ? e.message : String(e)}`)
    app.quit()
    return
  }
  const repo = new Repositorio(db)
  const handle = (canal: string, fn: (...a: any[]) => any): void => { ipcMain.handle(canal, (_evt, ...a) => fn(...a)) } // eslint-disable-line @typescript-eslint/no-explicit-any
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
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  db?.close()
  db = null
})
