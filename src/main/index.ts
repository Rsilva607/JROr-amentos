import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import type Database from 'better-sqlite3'
import { abrirBanco } from './db/abrir'
import { Repositorio } from './db/repositorio'
import { registrarIpc } from './ipc'

let db: Database.Database | null = null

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

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  db = abrirBanco(join(app.getPath('userData'), 'jr-orcamentos.db'))
  registrarIpc(new Repositorio(db), (canal, fn) => ipcMain.handle(canal, (_evt, ...a) => fn(...a)))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  db?.close()
  db = null
})
