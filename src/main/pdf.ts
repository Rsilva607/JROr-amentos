import { BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'

const LIMITE_MS = 15000

/** Monta o PDF do orçamento numa janela oculta (rota `#pdf-cliente=<id>` do renderer) e imprime. */
export async function gerarPdfCliente(orcamentoId: number): Promise<Buffer> {
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false
    }
  })
  const wcId = win.webContents.id
  let ouvinte: ((evt: Electron.IpcMainEvent) => void) | null = null
  let timer: NodeJS.Timeout | null = null
  try {
    const pronto = new Promise<void>((resolve, reject) => {
      ouvinte = (evt) => { if (evt.sender.id === wcId) resolve() }
      ipcMain.on('sistema:pdfPronto', ouvinte)
      timer = setTimeout(() => reject(new Error('Não foi possível montar o PDF')), LIMITE_MS)
    })
    const hash = `pdf-cliente=${orcamentoId}`
    const carga = process.env['ELECTRON_RENDERER_URL']
      ? win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#${hash}`)
      : win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
    carga.catch(() => { /* a falha de carga aparece como timeout */ })
    await pronto
    return await win.webContents.printToPDF({
      pageSize: 'A4', printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 }
    })
  } finally {
    if (timer) clearTimeout(timer)
    if (ouvinte) ipcMain.removeListener('sistema:pdfPronto', ouvinte)
    if (!win.isDestroyed()) win.destroy()
  }
}
